import { useState, useEffect } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Textarea } from "../components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Badge } from "../components/ui/badge";
import { Users, Plus, Trash2, Eye, AlertTriangle, Shield } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientRecords, setPatientRecords] = useState([]);
  const [patientAnalyses, setPatientAnalyses] = useState([]);
  const [formData, setFormData] = useState({
    name: "",
    age: "",
    gender: "",
    medical_history: ""
  });

  useEffect(() => {
    fetchPatients();
  }, []);

  const fetchPatients = async () => {
    try {
      const response = await axios.get(`${API}/patients`);
      setPatients(response.data);
    } catch (error) {
      toast.error("Failed to fetch patients");
    } finally {
      setLoading(false);
    }
  };

  const createPatient = async () => {
    if (!formData.name || !formData.age || !formData.gender) {
      toast.error("Please fill required fields");
      return;
    }

    try {
      await axios.post(`${API}/patients`, {
        ...formData,
        age: parseInt(formData.age)
      });
      toast.success("Patient created successfully");
      setDialogOpen(false);
      setFormData({ name: "", age: "", gender: "", medical_history: "" });
      fetchPatients();
    } catch (error) {
      toast.error("Failed to create patient");
    }
  };

  const deletePatient = async (patientId) => {
    if (!window.confirm("Are you sure? This will delete all associated records and analyses.")) {
      return;
    }

    try {
      await axios.delete(`${API}/patients/${patientId}`);
      toast.success("Patient deleted successfully");
      fetchPatients();
    } catch (error) {
      toast.error("Failed to delete patient");
    }
  };

  const viewPatientDetails = async (patient) => {
    setSelectedPatient(patient);
    try {
      const [recordsRes, analysesRes] = await Promise.all([
        axios.get(`${API}/records/${patient.id}`),
        axios.get(`${API}/analyses/${patient.id}`)
      ]);
      setPatientRecords(recordsRes.data);
      setPatientAnalyses(analysesRes.data);
      setViewDialogOpen(true);
    } catch (error) {
      toast.error("Failed to fetch patient details");
    }
  };

  const getRiskBadge = (score) => {
    if (score < 30) return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">Low</Badge>;
    if (score < 60) return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">Medium</Badge>;
    return <Badge className="bg-red-500/10 text-red-400 border-red-500/20">High</Badge>;
  };

  return (
    <div className="space-y-8" data-testid="patients-page">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">Patients</h1>
          <p className="text-slate-400 mt-1">Manage patient records and medical history</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-500" data-testid="add-patient-button">
              <Plus className="h-4 w-4 mr-2" />
              Add Patient
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-slate-900 border-slate-800 sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-slate-50">Add New Patient</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label className="text-slate-300">Full Name *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="John Doe"
                  className="bg-slate-950 border-slate-800"
                  data-testid="patient-name-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-300">Age *</Label>
                  <Input
                    type="number"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    placeholder="45"
                    className="bg-slate-950 border-slate-800"
                    data-testid="patient-age-input"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-300">Gender *</Label>
                  <Select value={formData.gender} onValueChange={(v) => setFormData({ ...formData, gender: v })}>
                    <SelectTrigger className="bg-slate-950 border-slate-800" data-testid="patient-gender-select">
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-900 border-slate-800">
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300">Medical History</Label>
                <Textarea
                  value={formData.medical_history}
                  onChange={(e) => setFormData({ ...formData, medical_history: e.target.value })}
                  placeholder="Previous conditions, allergies, medications..."
                  className="bg-slate-950 border-slate-800 resize-none"
                  rows={3}
                  data-testid="patient-history-input"
                />
              </div>
              <Button onClick={createPatient} className="w-full bg-blue-600 hover:bg-blue-500" data-testid="submit-patient-button">
                Create Patient
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Data Privacy Notice */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
        <Shield className="h-5 w-5 text-blue-400 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm text-blue-200 font-medium">HIPAA Compliant Data Handling</p>
          <p className="text-xs text-blue-400/80 mt-1">
            All patient data is stored securely with anonymized IDs. Personal information is protected in accordance with healthcare data regulations.
          </p>
        </div>
      </div>

      {/* Patients Table */}
      <Card className="bg-slate-900/50 border-slate-800">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-slate-50 flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-400" />
            Patient Registry
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-16 bg-slate-800 rounded animate-pulse" />
              ))}
            </div>
          ) : patients.length > 0 ? (
            <div className="rounded-lg border border-slate-800 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-800 hover:bg-transparent">
                    <TableHead className="text-slate-400">Anonymous ID</TableHead>
                    <TableHead className="text-slate-400">Name</TableHead>
                    <TableHead className="text-slate-400">Age</TableHead>
                    <TableHead className="text-slate-400">Gender</TableHead>
                    <TableHead className="text-slate-400">Created</TableHead>
                    <TableHead className="text-slate-400 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {patients.map((patient) => (
                    <TableRow key={patient.id} className="border-slate-800">
                      <TableCell className="font-mono text-xs text-slate-400">{patient.anonymous_id}</TableCell>
                      <TableCell className="font-medium text-slate-200">{patient.name}</TableCell>
                      <TableCell className="text-slate-300 tabular-nums">{patient.age}</TableCell>
                      <TableCell className="text-slate-300 capitalize">{patient.gender}</TableCell>
                      <TableCell className="text-slate-400 text-sm">
                        {new Date(patient.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-slate-400 hover:text-slate-200"
                            onClick={() => viewPatientDetails(patient)}
                            data-testid={`view-patient-${patient.id}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                            onClick={() => deletePatient(patient.id)}
                            data-testid={`delete-patient-${patient.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500">
              <Users className="h-16 w-16 mb-4 opacity-50" />
              <p>No patients registered yet</p>
              <p className="text-sm mt-1">Add a patient to get started</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Patient Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="bg-slate-900 border-slate-800 sm:max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-50">Patient Details</DialogTitle>
          </DialogHeader>
          {selectedPatient && (
            <div className="space-y-6 mt-4">
              {/* Patient Info */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-800/50">
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Name</p>
                  <p className="text-slate-200 font-medium">{selectedPatient.name}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Anonymous ID</p>
                  <p className="text-slate-300 font-mono text-sm">{selectedPatient.anonymous_id}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Age / Gender</p>
                  <p className="text-slate-200">{selectedPatient.age} / {selectedPatient.gender}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Created</p>
                  <p className="text-slate-300 text-sm">{new Date(selectedPatient.created_at).toLocaleString()}</p>
                </div>
                {selectedPatient.medical_history && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-500 uppercase tracking-wide">Medical History</p>
                    <p className="text-slate-300 text-sm mt-1">{selectedPatient.medical_history}</p>
                  </div>
                )}
              </div>

              {/* Records */}
              <div>
                <h4 className="text-sm font-semibold text-slate-300 mb-3">Medical Records ({patientRecords.length})</h4>
                {patientRecords.length > 0 ? (
                  <div className="space-y-2">
                    {patientRecords.map((record) => (
                      <div key={record.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                        <div>
                          <p className="text-sm text-slate-200">{record.title}</p>
                          <p className="text-xs text-slate-500">{record.record_type} • {new Date(record.created_at).toLocaleDateString()}</p>
                        </div>
                        <Badge className={record.record_type === 'image' ? 'bg-blue-500/10 text-blue-400' : 'bg-purple-500/10 text-purple-400'}>
                          {record.record_type}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No records uploaded</p>
                )}
              </div>

              {/* Analyses */}
              <div>
                <h4 className="text-sm font-semibold text-slate-300 mb-3">AI Analyses ({patientAnalyses.length})</h4>
                {patientAnalyses.length > 0 ? (
                  <div className="space-y-2">
                    {patientAnalyses.map((analysis) => (
                      <div key={analysis.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                        <div>
                          <p className="text-sm text-slate-200 capitalize">{analysis.analysis_type} Analysis</p>
                          <p className="text-xs text-slate-500">{analysis.findings?.length || 0} findings • {new Date(analysis.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {getRiskBadge(analysis.risk_score)}
                          <span className="text-sm font-semibold text-slate-300 tabular-nums">{analysis.risk_score}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No analyses performed</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
