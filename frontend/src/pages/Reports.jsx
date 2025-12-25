import { useState, useEffect } from "react";
import axios from "axios";
import { toast } from "sonner";
import jsPDF from "jspdf";
import "jspdf-autotable";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Label } from "../components/ui/label";
import { Badge } from "../components/ui/badge";
import { FileOutput, Download, Loader2, AlertTriangle, FileText, Activity, Shield } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Reports() {
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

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

  const fetchReportData = async (patientId) => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/report/${patientId}`);
      setReportData(response.data);
    } catch (error) {
      toast.error("Failed to fetch report data");
    } finally {
      setLoading(false);
    }
  };

  const handlePatientChange = (patientId) => {
    setSelectedPatient(patientId);
    if (patientId) {
      fetchReportData(patientId);
    } else {
      setReportData(null);
    }
  };

  const generatePDF = () => {
    if (!reportData) return;
    
    setGenerating(true);
    
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      
      // Header
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, pageWidth, 40, 'F');
      
      doc.setTextColor(248, 250, 252); // slate-50
      doc.setFontSize(24);
      doc.setFont("helvetica", "bold");
      doc.text("MedixPert", 14, 20);
      
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text("Medical AI Analysis Report", 14, 28);
      
      doc.setFontSize(8);
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 35);
      
      // Reset text color
      doc.setTextColor(30, 41, 59); // slate-800
      
      // Patient Info Section
      let yPos = 55;
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Patient Information", 14, yPos);
      
      yPos += 10;
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      
      const patient = reportData.patient;
      doc.text(`Name: ${patient.name}`, 14, yPos);
      doc.text(`Anonymous ID: ${patient.anonymous_id}`, 100, yPos);
      yPos += 7;
      doc.text(`Age: ${patient.age}`, 14, yPos);
      doc.text(`Gender: ${patient.gender}`, 100, yPos);
      
      if (patient.medical_history) {
        yPos += 10;
        doc.text("Medical History:", 14, yPos);
        yPos += 5;
        const historyLines = doc.splitTextToSize(patient.medical_history, pageWidth - 28);
        doc.text(historyLines, 14, yPos);
        yPos += historyLines.length * 5;
      }
      
      // Risk Score Section
      yPos += 15;
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Overall Risk Assessment", 14, yPos);
      
      yPos += 10;
      const riskScore = reportData.overall_risk_score;
      let riskColor;
      let riskLabel;
      if (riskScore < 30) {
        riskColor = [52, 211, 153]; // emerald-400
        riskLabel = "LOW";
      } else if (riskScore < 60) {
        riskColor = [251, 191, 36]; // amber-400
        riskLabel = "MEDIUM";
      } else {
        riskColor = [248, 113, 113]; // red-400
        riskLabel = "HIGH";
      }
      
      doc.setFillColor(...riskColor);
      doc.roundedRect(14, yPos - 5, 60, 20, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text(`${riskScore} - ${riskLabel}`, 20, yPos + 7);
      
      doc.setTextColor(30, 41, 59);
      
      // Statistics
      yPos += 25;
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Total Records: ${reportData.records_count}`, 14, yPos);
      doc.text(`Total Analyses: ${reportData.analyses_count}`, 100, yPos);
      
      // Analyses Table
      if (reportData.analyses.length > 0) {
        yPos += 15;
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("Analysis Results", 14, yPos);
        
        const tableData = reportData.analyses.map(a => [
          a.analysis_type.toUpperCase(),
          a.risk_score.toString(),
          a.confidence ? `${(a.confidence * 100).toFixed(1)}%` : 'N/A',
          (a.findings || []).slice(0, 3).join(', ').substring(0, 50) + '...',
          new Date(a.created_at).toLocaleDateString()
        ]);
        
        doc.autoTable({
          startY: yPos + 5,
          head: [['Type', 'Risk', 'Confidence', 'Key Findings', 'Date']],
          body: tableData,
          theme: 'striped',
          headStyles: { fillColor: [30, 58, 138], textColor: 255 },
          styles: { fontSize: 8, cellPadding: 3 },
          columnStyles: {
            0: { cellWidth: 25 },
            1: { cellWidth: 15 },
            2: { cellWidth: 25 },
            3: { cellWidth: 80 },
            4: { cellWidth: 25 }
          }
        });
        
        yPos = doc.lastAutoTable.finalY + 10;
      }
      
      // All Findings
      if (reportData.all_findings.length > 0) {
        if (yPos > 240) {
          doc.addPage();
          yPos = 20;
        }
        
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("Consolidated Findings", 14, yPos);
        
        yPos += 8;
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        
        reportData.all_findings.forEach((finding, idx) => {
          if (yPos > 270) {
            doc.addPage();
            yPos = 20;
          }
          doc.text(`• ${finding}`, 18, yPos);
          yPos += 6;
        });
      }
      
      // Disclaimer
      if (yPos > 250) {
        doc.addPage();
        yPos = 20;
      }
      
      yPos += 10;
      doc.setFillColor(254, 243, 199); // amber-100
      doc.roundedRect(14, yPos - 3, pageWidth - 28, 30, 3, 3, 'F');
      
      doc.setTextColor(180, 83, 9); // amber-700
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.text("IMPORTANT DISCLAIMER", 18, yPos + 5);
      
      doc.setFont("helvetica", "normal");
      const disclaimerLines = doc.splitTextToSize(reportData.disclaimer, pageWidth - 36);
      doc.text(disclaimerLines, 18, yPos + 12);
      
      // Footer
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setTextColor(148, 163, 184); // slate-400
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${pageCount}`, pageWidth - 30, 290);
        doc.text("Generated by MedixPert Medical AI", 14, 290);
      }
      
      // Save
      doc.save(`MedixPert_Report_${patient.anonymous_id}_${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success("Report downloaded successfully");
    } catch (error) {
      console.error("PDF generation error:", error);
      toast.error("Failed to generate PDF");
    } finally {
      setGenerating(false);
    }
  };

  const getRiskColor = (score) => {
    if (score < 30) return "text-emerald-400";
    if (score < 60) return "text-amber-400";
    return "text-red-400";
  };

  const getRiskBadge = (score) => {
    if (score < 30) return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">Low Risk</Badge>;
    if (score < 60) return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">Medium Risk</Badge>;
    return <Badge className="bg-red-500/10 text-red-400 border-red-500/20">High Risk</Badge>;
  };

  return (
    <div className="space-y-8" data-testid="reports-page">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">Reports</h1>
        <p className="text-slate-400 mt-1">Generate comprehensive medical AI analysis reports</p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <AlertTriangle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-amber-400/80">
          Generated reports are for informational and documentation purposes only. All AI findings must be validated by qualified healthcare professionals before clinical use.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Selection Panel */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <FileOutput className="h-5 w-5 text-blue-400" />
              Generate Report
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm text-slate-300">Select Patient</Label>
              <Select value={selectedPatient} onValueChange={handlePatientChange}>
                <SelectTrigger className="bg-slate-950 border-slate-800" data-testid="report-patient-select">
                  <SelectValue placeholder="Choose a patient" />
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

            {reportData && (
              <>
                <div className="p-4 rounded-lg bg-slate-800/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-400">Records</span>
                    <span className="text-lg font-semibold text-slate-200 tabular-nums">{reportData.records_count}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-400">Analyses</span>
                    <span className="text-lg font-semibold text-slate-200 tabular-nums">{reportData.analyses_count}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-400">Overall Risk</span>
                    <span className={`text-lg font-semibold tabular-nums ${getRiskColor(reportData.overall_risk_score)}`}>
                      {reportData.overall_risk_score}
                    </span>
                  </div>
                </div>

                <Button
                  onClick={generatePDF}
                  disabled={generating}
                  className="w-full bg-blue-600 hover:bg-blue-500"
                  data-testid="download-report-button"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Generating PDF...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-2" />
                      Download PDF Report
                    </>
                  )}
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Preview Panel */}
        <Card className="bg-slate-900/50 border-slate-800 lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <FileText className="h-5 w-5 text-purple-400" />
              Report Preview
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
                <p className="text-slate-400 mt-4">Loading report data...</p>
              </div>
            ) : reportData ? (
              <div className="space-y-6 animate-fade-in">
                {/* Patient Summary */}
                <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/50">
                  <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-blue-400" />
                    Patient Information
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500">Name</p>
                      <p className="text-slate-200">{reportData.patient.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Anonymous ID</p>
                      <p className="text-slate-300 font-mono text-sm">{reportData.patient.anonymous_id}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Age / Gender</p>
                      <p className="text-slate-200">{reportData.patient.age} / {reportData.patient.gender}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Overall Risk</p>
                      {getRiskBadge(reportData.overall_risk_score)}
                    </div>
                  </div>
                </div>

                {/* Analyses Summary */}
                {reportData.analyses.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                      <Activity className="h-4 w-4 text-purple-400" />
                      Analysis Results
                    </h3>
                    <div className="space-y-2">
                      {reportData.analyses.slice(0, 5).map((analysis) => (
                        <div key={analysis.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                          <div>
                            <p className="text-sm text-slate-200 capitalize">{analysis.analysis_type} Analysis</p>
                            <p className="text-xs text-slate-500">{analysis.findings?.length || 0} findings</p>
                          </div>
                          <div className="flex items-center gap-3">
                            {getRiskBadge(analysis.risk_score)}
                            <span className="text-sm font-semibold text-slate-300 tabular-nums">{analysis.risk_score}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Findings */}
                {reportData.all_findings.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-300">Consolidated Findings</h3>
                    <div className="flex flex-wrap gap-2">
                      {reportData.all_findings.slice(0, 10).map((finding, idx) => (
                        <span key={idx} className="px-3 py-1.5 text-xs rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          {finding}
                        </span>
                      ))}
                      {reportData.all_findings.length > 10 && (
                        <span className="px-3 py-1.5 text-xs rounded-full bg-slate-800 text-slate-500">
                          +{reportData.all_findings.length - 10} more
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Disclaimer Preview */}
                <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20">
                  <p className="text-xs text-amber-400/80">{reportData.disclaimer}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                <FileOutput className="h-16 w-16 mb-4 opacity-50" />
                <p>Select a patient to preview report</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
