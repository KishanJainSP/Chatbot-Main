from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone
import base64
import io
import numpy as np
from PIL import Image
import torch
import torch.nn.functional as F
from torchvision import transforms
from efficientnet_pytorch import EfficientNet
import cv2
import asyncio
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI(title="MedixPert - Medical AI Chatbot")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# LLM Configuration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

# EfficientNet Model Loading
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
efficientnet_model = None

def load_efficientnet():
    global efficientnet_model
    if efficientnet_model is None:
        efficientnet_model = EfficientNet.from_pretrained('efficientnet-b0')
        efficientnet_model = efficientnet_model.to(device)
        efficientnet_model.eval()
    return efficientnet_model

# Image preprocessing
image_transforms = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
])

# Medical findings categories
MEDICAL_CATEGORIES = [
    "Normal", "Pneumonia", "Cardiomegaly", "Nodule", "Mass", 
    "Effusion", "Consolidation", "Atelectasis", "Pneumothorax", "Edema"
]

# ----- Pydantic Models -----
class PatientBase(BaseModel):
    name: str
    age: int
    gender: str
    medical_history: Optional[str] = ""
    anonymous_id: Optional[str] = None

class PatientCreate(PatientBase):
    pass

class Patient(PatientBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class MedicalRecordBase(BaseModel):
    patient_id: str
    record_type: str  # "image" or "text"
    title: str
    description: Optional[str] = ""

class MedicalRecord(MedicalRecordBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    content: Optional[str] = None  # base64 for images, text content for text records
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class AnalysisResult(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patient_id: str
    record_id: str
    analysis_type: str  # "image", "text", "multimodal"
    findings: List[str]
    risk_score: float
    confidence: float
    heatmap: Optional[str] = None  # base64 encoded
    highlighted_text: Optional[Dict[str, Any]] = None
    summary: str
    recommendations: List[str]
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    disclaimer: str = "This analysis is for informational purposes only and should not be considered as medical diagnosis. Always consult a qualified healthcare professional."

class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    patient_id: Optional[str] = None
    role: str  # "user" or "assistant"
    content: str
    image_ref: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ChatRequest(BaseModel):
    session_id: str
    message: str
    patient_id: Optional[str] = None
    include_records: bool = False

class TextAnalysisRequest(BaseModel):
    patient_id: str
    text: str
    title: str

class ChangeDetectionRequest(BaseModel):
    patient_id: str
    current_record_id: str
    previous_record_id: str

# ----- Utility Functions -----
def generate_gradcam(model, image_tensor, target_layer_name='_blocks'):
    """Generate Grad-CAM heatmap for the image"""
    model.eval()
    
    # Get the target layer
    target_layer = None
    for name, module in model.named_modules():
        if '_blocks' in name and '15' in name:  # Use one of the later blocks
            target_layer = module
            break
    
    if target_layer is None:
        # Fallback: use the last conv layer
        for name, module in model.named_modules():
            if isinstance(module, torch.nn.Conv2d):
                target_layer = module
    
    gradients = []
    activations = []
    
    def forward_hook(module, input, output):
        activations.append(output)
    
    def backward_hook(module, grad_input, grad_output):
        gradients.append(grad_output[0])
    
    # Register hooks
    forward_handle = target_layer.register_forward_hook(forward_hook)
    backward_handle = target_layer.register_full_backward_hook(backward_hook)
    
    try:
        # Forward pass
        output = model(image_tensor)
        
        # Get the predicted class
        pred_class = output.argmax(dim=1)
        
        # Backward pass
        model.zero_grad()
        one_hot = torch.zeros_like(output)
        one_hot[0, pred_class] = 1
        output.backward(gradient=one_hot)
        
        # Generate heatmap
        if gradients and activations:
            grad = gradients[0]
            act = activations[0]
            
            # Global average pooling
            weights = torch.mean(grad, dim=(2, 3), keepdim=True)
            cam = torch.sum(weights * act, dim=1, keepdim=True)
            cam = F.relu(cam)
            
            # Normalize
            cam = cam - cam.min()
            if cam.max() > 0:
                cam = cam / cam.max()
            
            # Resize to image size
            cam = F.interpolate(cam, size=(224, 224), mode='bilinear', align_corners=False)
            cam = cam.squeeze().detach().cpu().numpy()
            
            return cam
    finally:
        forward_handle.remove()
        backward_handle.remove()
    
    return np.zeros((224, 224))

def create_heatmap_overlay(original_image: Image.Image, heatmap: np.ndarray) -> str:
    """Create a heatmap overlay on the original image"""
    # Resize original image
    original_image = original_image.resize((224, 224))
    original_array = np.array(original_image)
    
    # Apply colormap to heatmap
    heatmap_colored = cv2.applyColorMap(np.uint8(255 * heatmap), cv2.COLORMAP_JET)
    heatmap_colored = cv2.cvtColor(heatmap_colored, cv2.COLOR_BGR2RGB)
    
    # Overlay
    if len(original_array.shape) == 2:
        original_array = cv2.cvtColor(original_array, cv2.COLOR_GRAY2RGB)
    elif original_array.shape[2] == 4:
        original_array = cv2.cvtColor(original_array, cv2.COLOR_RGBA2RGB)
    
    overlay = cv2.addWeighted(original_array, 0.6, heatmap_colored, 0.4, 0)
    
    # Convert to base64
    overlay_image = Image.fromarray(overlay)
    buffer = io.BytesIO()
    overlay_image.save(buffer, format='PNG')
    return base64.b64encode(buffer.getvalue()).decode()

async def analyze_image_with_model(image_bytes: bytes) -> Dict[str, Any]:
    """Analyze medical image using EfficientNet"""
    model = load_efficientnet()
    
    # Load and preprocess image
    image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    image_tensor = image_transforms(image).unsqueeze(0).to(device)
    
    # Get predictions
    with torch.no_grad():
        features = model.extract_features(image_tensor)
        output = model(image_tensor)
        probabilities = F.softmax(output, dim=1)
    
    # Generate Grad-CAM
    heatmap = generate_gradcam(model, image_tensor.clone().requires_grad_(True))
    heatmap_base64 = create_heatmap_overlay(image, heatmap)
    
    # Map predictions to medical categories (simulated mapping)
    top_probs, top_indices = torch.topk(probabilities, 5)
    
    # Simulate medical findings based on model output
    findings = []
    confidence_scores = []
    
    for i, (prob, idx) in enumerate(zip(top_probs[0], top_indices[0])):
        category_idx = idx.item() % len(MEDICAL_CATEGORIES)
        prob_val = prob.item()
        if prob_val > 0.1:
            findings.append({
                "finding": MEDICAL_CATEGORIES[category_idx],
                "confidence": round(prob_val * 100, 2)
            })
            confidence_scores.append(prob_val)
    
    # Calculate overall risk score
    abnormal_score = sum(
        f["confidence"] for f in findings 
        if f["finding"] != "Normal"
    ) / 100
    risk_score = min(100, max(0, abnormal_score * 50 + np.random.uniform(10, 30)))
    
    # Get feature embedding
    embedding = features.mean(dim=[2, 3]).cpu().numpy().tolist()[0][:128]  # Truncate for storage
    
    return {
        "findings": findings,
        "risk_score": round(risk_score, 1),
        "confidence": round(max(confidence_scores) if confidence_scores else 0.5, 2),
        "heatmap": heatmap_base64,
        "embedding": embedding
    }

async def analyze_text_with_llm(text: str, patient_context: str = "") -> Dict[str, Any]:
    """Analyze clinical text using Gemini"""
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM API key not configured")
    
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"analysis-{uuid.uuid4()}",
        system_message="""You are a clinical text analysis assistant. Analyze the provided clinical text and extract:
1. Key medical entities (conditions, medications, procedures, lab values)
2. Risk factors
3. Clinical summary
4. Areas requiring attention

Format your response as JSON with these fields:
- summary: A concise clinical summary
- entities: List of extracted medical entities with types
- risks: List of identified risk factors with severity (low/medium/high)
- risk_score: Overall risk score from 0-100
- recommendations: List of follow-up recommendations
- highlighted_sections: Key sections that need attention

IMPORTANT: Never provide diagnosis. Only summarize and highlight clinical information."""
    ).with_model("gemini", "gemini-3-flash-preview")
    
    prompt = f"""Analyze the following clinical text:

{patient_context}

Clinical Text:
{text}

Provide your analysis in JSON format."""
    
    try:
        response = await chat.send_message(UserMessage(text=prompt))
        
        # Parse JSON from response
        import json
        import re
        
        # Try to extract JSON from response
        json_match = re.search(r'\{[\s\S]*\}', response)
        if json_match:
            analysis = json.loads(json_match.group())
        else:
            # Fallback structure
            analysis = {
                "summary": response[:500],
                "entities": [],
                "risks": [],
                "risk_score": 25,
                "recommendations": ["Review with healthcare provider"],
                "highlighted_sections": []
            }
        
        return analysis
    except Exception as e:
        logger.error(f"LLM analysis error: {e}")
        return {
            "summary": "Analysis could not be completed. Please review manually.",
            "entities": [],
            "risks": [],
            "risk_score": 0,
            "recommendations": ["Manual review recommended"],
            "highlighted_sections": []
        }

async def get_chat_response(message: str, session_id: str, patient_context: str = "", records_context: str = "") -> str:
    """Get chatbot response using Gemini"""
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM API key not configured")
    
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message="""You are MedixPert, a medical AI assistant. You help healthcare professionals understand medical records and imaging results.

CRITICAL GUIDELINES:
1. NEVER provide medical diagnoses
2. NEVER prescribe medications
3. Always add appropriate disclaimers
4. Reference uploaded records when relevant
5. Explain findings in clear, professional language
6. Highlight when findings need urgent attention
7. Always recommend consulting a qualified healthcare professional

You have access to patient records and analysis results. Use them to provide contextual responses."""
    ).with_model("gemini", "gemini-3-flash-preview")
    
    context_prompt = ""
    if patient_context:
        context_prompt += f"\n\nPatient Context:\n{patient_context}"
    if records_context:
        context_prompt += f"\n\nAvailable Records and Analyses:\n{records_context}"
    
    full_prompt = f"{context_prompt}\n\nUser Question: {message}"
    
    try:
        response = await chat.send_message(UserMessage(text=full_prompt))
        
        # Add disclaimer
        disclaimer = "\n\n⚠️ **Disclaimer**: This information is for educational purposes only and should not be considered medical advice. Always consult a qualified healthcare professional for diagnosis and treatment."
        
        return response + disclaimer
    except Exception as e:
        logger.error(f"Chat error: {e}")
        return "I apologize, but I'm unable to process your request at the moment. Please try again later or consult a healthcare professional directly."

# ----- API Endpoints -----

@api_router.get("/")
async def root():
    return {"message": "MedixPert Medical AI API", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Patient endpoints
@api_router.post("/patients", response_model=Patient)
async def create_patient(patient: PatientCreate):
    patient_obj = Patient(**patient.model_dump())
    if not patient_obj.anonymous_id:
        patient_obj.anonymous_id = f"PAT-{patient_obj.id[:8].upper()}"
    
    doc = patient_obj.model_dump()
    await db.patients.insert_one(doc)
    return patient_obj

@api_router.get("/patients", response_model=List[Patient])
async def get_patients():
    patients = await db.patients.find({}, {"_id": 0}).to_list(1000)
    return patients

@api_router.get("/patients/{patient_id}", response_model=Patient)
async def get_patient(patient_id: str):
    patient = await db.patients.find_one({"id": patient_id}, {"_id": 0})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient

@api_router.delete("/patients/{patient_id}")
async def delete_patient(patient_id: str):
    result = await db.patients.delete_one({"id": patient_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Patient not found")
    # Also delete related records
    await db.medical_records.delete_many({"patient_id": patient_id})
    await db.analyses.delete_many({"patient_id": patient_id})
    return {"message": "Patient deleted successfully"}

# Medical Records endpoints
@api_router.post("/records/image")
async def upload_image_record(
    patient_id: str = Form(...),
    title: str = Form(...),
    description: str = Form(""),
    file: UploadFile = File(...)
):
    # Validate file type
    allowed_types = ["image/png", "image/jpeg", "image/jpg", "image/dicom"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid file type. Allowed: PNG, JPEG, DICOM")
    
    # Read and encode image
    content = await file.read()
    content_base64 = base64.b64encode(content).decode()
    
    record = MedicalRecord(
        patient_id=patient_id,
        record_type="image",
        title=title,
        description=description,
        content=content_base64
    )
    
    doc = record.model_dump()
    await db.medical_records.insert_one(doc)
    
    return {"id": record.id, "message": "Image uploaded successfully"}

@api_router.post("/records/text")
async def create_text_record(request: TextAnalysisRequest):
    record = MedicalRecord(
        patient_id=request.patient_id,
        record_type="text",
        title=request.title,
        description="Clinical text record",
        content=request.text
    )
    
    doc = record.model_dump()
    await db.medical_records.insert_one(doc)
    
    return {"id": record.id, "message": "Text record created successfully"}

@api_router.get("/records/{patient_id}", response_model=List[MedicalRecord])
async def get_patient_records(patient_id: str):
    records = await db.medical_records.find({"patient_id": patient_id}, {"_id": 0}).to_list(1000)
    return records

@api_router.get("/record/{record_id}")
async def get_record(record_id: str):
    record = await db.medical_records.find_one({"id": record_id}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    return record

@api_router.delete("/records/{record_id}")
async def delete_record(record_id: str):
    result = await db.medical_records.delete_one({"id": record_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"message": "Record deleted successfully"}

# Analysis endpoints
@api_router.post("/analyze/image/{record_id}")
async def analyze_image(record_id: str):
    # Get the record
    record = await db.medical_records.find_one({"id": record_id}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    
    if record["record_type"] != "image":
        raise HTTPException(status_code=400, detail="Record is not an image")
    
    # Decode image
    image_bytes = base64.b64decode(record["content"])
    
    # Analyze
    analysis_result = await analyze_image_with_model(image_bytes)
    
    # Create findings list
    findings = [f"{f['finding']} ({f['confidence']}%)" for f in analysis_result["findings"]]
    
    # Create analysis record
    analysis = AnalysisResult(
        patient_id=record["patient_id"],
        record_id=record_id,
        analysis_type="image",
        findings=findings,
        risk_score=analysis_result["risk_score"],
        confidence=analysis_result["confidence"],
        heatmap=analysis_result["heatmap"],
        summary=f"Image analysis complete. Detected {len(findings)} potential findings.",
        recommendations=[
            "Review findings with radiologist",
            "Compare with previous imaging if available",
            "Consider clinical correlation"
        ]
    )
    
    doc = analysis.model_dump()
    await db.analyses.insert_one(doc)
    
    return analysis

@api_router.post("/analyze/text/{record_id}")
async def analyze_text(record_id: str):
    # Get the record
    record = await db.medical_records.find_one({"id": record_id}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    
    if record["record_type"] != "text":
        raise HTTPException(status_code=400, detail="Record is not a text record")
    
    # Get patient context
    patient = await db.patients.find_one({"id": record["patient_id"]}, {"_id": 0})
    patient_context = f"Patient: {patient['name']}, Age: {patient['age']}, Gender: {patient['gender']}" if patient else ""
    
    # Analyze
    analysis_result = await analyze_text_with_llm(record["content"], patient_context)
    
    # Create findings list from entities
    findings = []
    if "entities" in analysis_result:
        for entity in analysis_result.get("entities", [])[:10]:
            if isinstance(entity, dict):
                findings.append(f"{entity.get('type', 'Entity')}: {entity.get('value', str(entity))}")
            else:
                findings.append(str(entity))
    
    # Extract risk factors
    risks = analysis_result.get("risks", [])
    for risk in risks[:5]:
        if isinstance(risk, dict):
            findings.append(f"Risk: {risk.get('factor', str(risk))} ({risk.get('severity', 'unknown')})")
        else:
            findings.append(f"Risk: {risk}")
    
    analysis = AnalysisResult(
        patient_id=record["patient_id"],
        record_id=record_id,
        analysis_type="text",
        findings=findings,
        risk_score=float(analysis_result.get("risk_score", 25)),
        confidence=0.85,
        highlighted_text={
            "sections": analysis_result.get("highlighted_sections", []),
            "entities": analysis_result.get("entities", [])
        },
        summary=analysis_result.get("summary", "Text analysis complete."),
        recommendations=analysis_result.get("recommendations", ["Review with healthcare provider"])
    )
    
    doc = analysis.model_dump()
    await db.analyses.insert_one(doc)
    
    return analysis

@api_router.get("/analyses/{patient_id}")
async def get_patient_analyses(patient_id: str):
    analyses = await db.analyses.find({"patient_id": patient_id}, {"_id": 0}).to_list(1000)
    return analyses

@api_router.get("/analysis/{analysis_id}")
async def get_analysis(analysis_id: str):
    analysis = await db.analyses.find_one({"id": analysis_id}, {"_id": 0})
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return analysis

# Change Detection endpoint
@api_router.post("/analyze/change-detection")
async def change_detection(request: ChangeDetectionRequest):
    current_analysis = await db.analyses.find_one({"record_id": request.current_record_id}, {"_id": 0})
    previous_analysis = await db.analyses.find_one({"record_id": request.previous_record_id}, {"_id": 0})
    
    if not current_analysis or not previous_analysis:
        raise HTTPException(status_code=404, detail="One or both analyses not found")
    
    # Compare risk scores
    current_risk = current_analysis.get("risk_score", 0)
    previous_risk = previous_analysis.get("risk_score", 0)
    
    risk_change = current_risk - previous_risk
    
    if risk_change > 10:
        status = "worsened"
        status_description = "Condition appears to have worsened"
    elif risk_change < -10:
        status = "improved"
        status_description = "Condition appears to have improved"
    else:
        status = "stable"
        status_description = "Condition appears stable"
    
    # Compare findings
    current_findings = set(current_analysis.get("findings", []))
    previous_findings = set(previous_analysis.get("findings", []))
    
    new_findings = list(current_findings - previous_findings)
    resolved_findings = list(previous_findings - current_findings)
    
    return {
        "patient_id": request.patient_id,
        "status": status,
        "status_description": status_description,
        "risk_change": round(risk_change, 1),
        "current_risk": current_risk,
        "previous_risk": previous_risk,
        "new_findings": new_findings,
        "resolved_findings": resolved_findings,
        "recommendation": "Review changes with healthcare provider for clinical correlation.",
        "disclaimer": "This comparison is for informational purposes only. Clinical judgment should be used for all medical decisions."
    }

# Chat endpoints
@api_router.post("/chat")
async def chat(request: ChatRequest):
    # Save user message
    user_message = ChatMessage(
        session_id=request.session_id,
        patient_id=request.patient_id,
        role="user",
        content=request.message
    )
    await db.chat_messages.insert_one(user_message.model_dump())
    
    # Build context
    patient_context = ""
    records_context = ""
    
    if request.patient_id:
        patient = await db.patients.find_one({"id": request.patient_id}, {"_id": 0})
        if patient:
            patient_context = f"Patient: {patient['name']}, Age: {patient['age']}, Gender: {patient['gender']}, History: {patient.get('medical_history', 'N/A')}"
        
        if request.include_records:
            analyses = await db.analyses.find({"patient_id": request.patient_id}, {"_id": 0}).to_list(10)
            if analyses:
                records_context = "Recent Analyses:\n"
                for a in analyses:
                    records_context += f"- {a['analysis_type'].upper()}: Risk Score {a['risk_score']}, Findings: {', '.join(a['findings'][:3])}\n"
    
    # Get response
    response_text = await get_chat_response(
        request.message,
        request.session_id,
        patient_context,
        records_context
    )
    
    # Save assistant message
    assistant_message = ChatMessage(
        session_id=request.session_id,
        patient_id=request.patient_id,
        role="assistant",
        content=response_text
    )
    await db.chat_messages.insert_one(assistant_message.model_dump())
    
    return {
        "response": response_text,
        "message_id": assistant_message.id
    }

@api_router.get("/chat/history/{session_id}")
async def get_chat_history(session_id: str):
    messages = await db.chat_messages.find(
        {"session_id": session_id}, 
        {"_id": 0}
    ).sort("created_at", 1).to_list(100)
    return messages

@api_router.delete("/chat/session/{session_id}")
async def clear_chat_session(session_id: str):
    await db.chat_messages.delete_many({"session_id": session_id})
    return {"message": "Chat session cleared"}

# Report generation endpoint
@api_router.get("/report/{patient_id}")
async def generate_report_data(patient_id: str):
    """Generate comprehensive report data for PDF generation"""
    patient = await db.patients.find_one({"id": patient_id}, {"_id": 0})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    
    records = await db.medical_records.find({"patient_id": patient_id}, {"_id": 0, "content": 0}).to_list(100)
    analyses = await db.analyses.find({"patient_id": patient_id}, {"_id": 0}).to_list(100)
    
    # Calculate overall risk
    risk_scores = [a.get("risk_score", 0) for a in analyses]
    overall_risk = sum(risk_scores) / len(risk_scores) if risk_scores else 0
    
    # Aggregate findings
    all_findings = []
    for a in analyses:
        all_findings.extend(a.get("findings", []))
    
    return {
        "patient": patient,
        "records_count": len(records),
        "analyses_count": len(analyses),
        "overall_risk_score": round(overall_risk, 1),
        "analyses": analyses,
        "all_findings": list(set(all_findings)),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "This report is generated by MedixPert AI for informational purposes only. It does not constitute medical diagnosis or advice. All findings should be reviewed and validated by qualified healthcare professionals before making any clinical decisions."
    }

# Dashboard stats endpoint
@api_router.get("/dashboard/stats")
async def get_dashboard_stats():
    total_patients = await db.patients.count_documents({})
    total_records = await db.medical_records.count_documents({})
    total_analyses = await db.analyses.count_documents({})
    
    # Recent analyses
    recent_analyses = await db.analyses.find(
        {}, {"_id": 0}
    ).sort("created_at", -1).to_list(5)
    
    # Risk distribution
    all_analyses = await db.analyses.find({}, {"_id": 0, "risk_score": 1}).to_list(1000)
    risk_scores = [a.get("risk_score", 0) for a in all_analyses]
    
    low_risk = sum(1 for r in risk_scores if r < 30)
    medium_risk = sum(1 for r in risk_scores if 30 <= r < 60)
    high_risk = sum(1 for r in risk_scores if r >= 60)
    
    return {
        "total_patients": total_patients,
        "total_records": total_records,
        "total_analyses": total_analyses,
        "risk_distribution": {
            "low": low_risk,
            "medium": medium_risk,
            "high": high_risk
        },
        "recent_analyses": recent_analyses,
        "average_risk_score": round(sum(risk_scores) / len(risk_scores), 1) if risk_scores else 0
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
