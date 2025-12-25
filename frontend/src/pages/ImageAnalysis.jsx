import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Progress } from "../components/ui/progress";
import { Upload, Image as ImageIcon, AlertTriangle, Activity, Loader2, X, Eye } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function ImageAnalysis() {
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [title, setTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    fetchPatients();
  }, []);

  const fetchPatients = async () => {
    try {
      const response = await axios.get(`${API}/patients`);
      setPatients(response.data);
    } catch (error) {
      toast.error("Failed to fetch patients");
    }
  };

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileSelect = (file) => {
    if (!file.type.startsWith('image/')) {
      toast.error("Please select an image file");
      return;
    }
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target.result);
    reader.readAsDataURL(file);
    setAnalysis(null);
  };

  const handleUploadAndAnalyze = async () => {
    if (!selectedPatient || !title || !selectedFile) {
      toast.error("Please fill all fields and select an image");
      return;
    }

    setUploading(true);
    try {
      // Upload image
      const formData = new FormData();
      formData.append("patient_id", selectedPatient);
      formData.append("title", title);
      formData.append("file", selectedFile);

      const uploadResponse = await axios.post(`${API}/records/image`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      toast.success("Image uploaded successfully");
      
      // Analyze image
      setUploading(false);
      setAnalyzing(true);
      
      const analysisResponse = await axios.post(`${API}/analyze/image/${uploadResponse.data.id}`);
      setAnalysis(analysisResponse.data);
      toast.success("Analysis complete");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to process image");
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  };

  const clearSelection = () => {
    setSelectedFile(null);
    setPreview(null);
    setAnalysis(null);
    setTitle("");
  };

  const getRiskColor = (score) => {
    if (score < 30) return "text-emerald-400";
    if (score < 60) return "text-amber-400";
    return "text-red-400";
  };

  const getRiskBg = (score) => {
    if (score < 30) return "bg-emerald-500";
    if (score < 60) return "bg-amber-500";
    return "bg-red-500";
  };

  return (
    <div className="space-y-8" data-testid="image-analysis-page">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">Image Analysis</h1>
        <p className="text-slate-400 mt-1">Upload and analyze medical images with AI-powered Grad-CAM visualization</p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <AlertTriangle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-amber-400/80">
          AI image analysis is for informational purposes only. All findings must be reviewed by a qualified radiologist or healthcare professional.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Section */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <Upload className="h-5 w-5 text-blue-400" />
              Upload Medical Image
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Patient Selection */}
            <div className="space-y-2">
              <Label className="text-sm text-slate-300">Select Patient</Label>
              <Select value={selectedPatient} onValueChange={setSelectedPatient}>
                <SelectTrigger className="bg-slate-950 border-slate-800" data-testid="patient-select">
                  <SelectValue placeholder="Select a patient" />
                </SelectTrigger>
                <SelectContent className="bg-slate-900 border-slate-800">
                  {patients.map((patient) => (
                    <SelectItem key={patient.id} value={patient.id}>
                      {patient.name} ({patient.anonymous_id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Title */}
            <div className="space-y-2">
              <Label className="text-sm text-slate-300">Image Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Chest X-Ray - Frontal"
                className="bg-slate-950 border-slate-800"
                data-testid="image-title-input"
              />
            </div>

            {/* File Upload */}
            <div className="space-y-2">
              <Label className="text-sm text-slate-300">Medical Image</Label>
              <div
                className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                  dragActive 
                    ? "border-blue-500 bg-blue-500/10" 
                    : "border-slate-700 hover:border-slate-600"
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                data-testid="file-drop-zone"
              >
                {preview ? (
                  <div className="relative">
                    <img 
                      src={preview} 
                      alt="Preview" 
                      className="max-h-64 mx-auto rounded-lg"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute top-2 right-2 bg-slate-900/80 hover:bg-slate-800"
                      onClick={clearSelection}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <ImageIcon className="h-12 w-12 mx-auto text-slate-600 mb-4" />
                    <p className="text-sm text-slate-400 mb-2">
                      Drag and drop your medical image here, or
                    </p>
                    <label className="cursor-pointer">
                      <span className="text-blue-400 hover:text-blue-300">browse files</span>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                        data-testid="file-input"
                      />
                    </label>
                    <p className="text-xs text-slate-500 mt-2">Supports: PNG, JPEG, DICOM</p>
                  </>
                )}
              </div>
            </div>

            {/* Upload Button */}
            <Button
              onClick={handleUploadAndAnalyze}
              disabled={!selectedPatient || !title || !selectedFile || uploading || analyzing}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white"
              data-testid="analyze-button"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing with EfficientNet...
                </>
              ) : (
                <>
                  <Activity className="h-4 w-4 mr-2" />
                  Upload & Analyze
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Analysis Results */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <Eye className="h-5 w-5 text-purple-400" />
              Analysis Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analyzing ? (
              <div className="flex flex-col items-center justify-center py-16 space-y-4">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
                  <Activity className="h-8 w-8 text-blue-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                </div>
                <p className="text-slate-400">Running AI analysis...</p>
                <p className="text-xs text-slate-500">EfficientNet + Grad-CAM</p>
              </div>
            ) : analysis ? (
              <div className="space-y-6 animate-fade-in">
                {/* Risk Score */}
                <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-slate-400">Risk Score</span>
                    <span className={`text-2xl font-bold tabular-nums ${getRiskColor(analysis.risk_score)}`}>
                      {analysis.risk_score}
                    </span>
                  </div>
                  <Progress value={analysis.risk_score} className="h-2" indicatorClassName={getRiskBg(analysis.risk_score)} />
                </div>

                {/* Confidence */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30">
                  <span className="text-sm text-slate-400">Model Confidence</span>
                  <span className="text-sm font-semibold text-slate-200 tabular-nums">
                    {(analysis.confidence * 100).toFixed(1)}%
                  </span>
                </div>

                {/* Heatmap */}
                {analysis.heatmap && (
                  <div className="space-y-2">
                    <Label className="text-sm text-slate-300">Grad-CAM Heatmap</Label>
                    <div className="rounded-xl overflow-hidden border border-slate-700">
                      <img 
                        src={`data:image/png;base64,${analysis.heatmap}`} 
                        alt="Grad-CAM Heatmap"
                        className="w-full"
                        data-testid="heatmap-image"
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      Highlighted regions indicate areas of interest detected by the AI model.
                    </p>
                  </div>
                )}

                {/* Findings */}
                <div className="space-y-2">
                  <Label className="text-sm text-slate-300">Detected Findings</Label>
                  <div className="space-y-2">
                    {analysis.findings?.map((finding, idx) => (
                      <div 
                        key={idx}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50"
                      >
                        <span className="text-sm text-slate-200">{finding}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Disclaimer */}
                <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-800/30">
                  {analysis.disclaimer}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                <ImageIcon className="h-16 w-16 mb-4 opacity-50" />
                <p>Upload an image to see analysis results</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
