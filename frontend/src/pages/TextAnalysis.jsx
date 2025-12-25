import { useState, useEffect } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Progress } from "../components/ui/progress";
import { FileText, AlertTriangle, Brain, Loader2, Sparkles, Tag, AlertCircle } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function TextAnalysis() {
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [title, setTitle] = useState("");
  const [clinicalText, setClinicalText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);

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

  const handleAnalyze = async () => {
    if (!selectedPatient || !title || !clinicalText.trim()) {
      toast.error("Please fill all fields");
      return;
    }

    setAnalyzing(true);
    try {
      // Create text record
      const recordResponse = await axios.post(`${API}/records/text`, {
        patient_id: selectedPatient,
        title: title,
        text: clinicalText
      });

      // Analyze text
      const analysisResponse = await axios.post(`${API}/analyze/text/${recordResponse.data.id}`);
      setAnalysis(analysisResponse.data);
      toast.success("Analysis complete");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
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

  const getSeverityColor = (severity) => {
    switch (severity?.toLowerCase()) {
      case "high": return "text-red-400 bg-red-500/10 border-red-500/20";
      case "medium": return "text-amber-400 bg-amber-500/10 border-amber-500/20";
      default: return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
    }
  };

  const sampleText = `Patient presents with complaints of persistent cough for 2 weeks, mild fever, and shortness of breath. 
Physical examination reveals:
- Temperature: 38.2°C
- Blood Pressure: 130/85 mmHg
- Heart Rate: 88 bpm
- Respiratory Rate: 22 breaths/min
- SpO2: 94% on room air

Auscultation findings: Bilateral crackles in lower lung fields.
Lab Results: WBC 12,500/μL, CRP 45 mg/L

History: Type 2 Diabetes (controlled on Metformin), Hypertension (on Lisinopril).
Allergies: Penicillin

Assessment: Suspected community-acquired pneumonia.
Plan: Chest X-ray ordered, empiric antibiotic therapy initiated.`;

  return (
    <div className="space-y-8" data-testid="text-analysis-page">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">Text Analysis</h1>
        <p className="text-slate-400 mt-1">Analyze clinical notes and medical records with AI-powered NLP</p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <AlertTriangle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-amber-400/80">
          AI text analysis extracts and summarizes clinical information. All findings must be verified by a qualified healthcare professional before clinical decision-making.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Section */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <FileText className="h-5 w-5 text-blue-400" />
              Clinical Text Input
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Patient Selection */}
            <div className="space-y-2">
              <Label className="text-sm text-slate-300">Select Patient</Label>
              <Select value={selectedPatient} onValueChange={setSelectedPatient}>
                <SelectTrigger className="bg-slate-950 border-slate-800" data-testid="patient-select-text">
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
              <Label className="text-sm text-slate-300">Record Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Initial Consultation Notes"
                className="bg-slate-950 border-slate-800"
                data-testid="text-title-input"
              />
            </div>

            {/* Clinical Text */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm text-slate-300">Clinical Notes</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-blue-400 hover:text-blue-300"
                  onClick={() => setClinicalText(sampleText)}
                >
                  Load Sample
                </Button>
              </div>
              <Textarea
                value={clinicalText}
                onChange={(e) => setClinicalText(e.target.value)}
                placeholder="Enter clinical notes, lab results, discharge summaries, or any medical text..."
                className="bg-slate-950 border-slate-800 min-h-[250px] resize-none"
                data-testid="clinical-text-input"
              />
              <p className="text-xs text-slate-500">{clinicalText.length} characters</p>
            </div>

            {/* Analyze Button */}
            <Button
              onClick={handleAnalyze}
              disabled={!selectedPatient || !title || !clinicalText.trim() || analyzing}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white"
              data-testid="analyze-text-button"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing with Gemini...
                </>
              ) : (
                <>
                  <Brain className="h-4 w-4 mr-2" />
                  Analyze Clinical Text
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Analysis Results */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-400" />
              Analysis Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analyzing ? (
              <div className="flex flex-col items-center justify-center py-16 space-y-4">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
                  <Brain className="h-8 w-8 text-purple-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                </div>
                <p className="text-slate-400">Processing clinical text...</p>
                <p className="text-xs text-slate-500">Using ClinicalBERT + Gemini 3 Flash</p>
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

                {/* Summary */}
                <div className="space-y-2">
                  <Label className="text-sm text-slate-300 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-400" />
                    Clinical Summary
                  </Label>
                  <div className="p-4 rounded-lg bg-slate-800/30 border border-slate-700/50">
                    <p className="text-sm text-slate-200 leading-relaxed">{analysis.summary}</p>
                  </div>
                </div>

                {/* Findings */}
                {analysis.findings?.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm text-slate-300 flex items-center gap-2">
                      <Tag className="h-4 w-4 text-emerald-400" />
                      Extracted Entities & Findings
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {analysis.findings.map((finding, idx) => (
                        <span 
                          key={idx}
                          className="px-3 py-1.5 text-xs rounded-full bg-slate-800 text-slate-300 border border-slate-700"
                        >
                          {finding}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recommendations */}
                {analysis.recommendations?.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm text-slate-300 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-400" />
                      Recommendations
                    </Label>
                    <div className="space-y-2">
                      {analysis.recommendations.map((rec, idx) => (
                        <div 
                          key={idx}
                          className="flex items-start gap-2 p-3 rounded-lg bg-slate-800/30 border border-slate-700/50"
                        >
                          <span className="text-xs text-blue-400 font-semibold mt-0.5">{idx + 1}.</span>
                          <span className="text-sm text-slate-200">{rec}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Disclaimer */}
                <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-800/30">
                  {analysis.disclaimer}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                <FileText className="h-16 w-16 mb-4 opacity-50" />
                <p>Enter clinical text to see analysis results</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
