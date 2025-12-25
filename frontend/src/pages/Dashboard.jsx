import { useState, useEffect } from "react";
import axios from "axios";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Activity, Users, FileText, Brain, TrendingUp, TrendingDown, Minus, AlertTriangle } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis } from "recharts";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Dashboard() {
  const [stats, setStats] = useState({
    total_patients: 0,
    total_records: 0,
    total_analyses: 0,
    risk_distribution: { low: 0, medium: 0, high: 0 },
    recent_analyses: [],
    average_risk_score: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const response = await axios.get(`${API}/dashboard/stats`);
      setStats(response.data);
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const riskData = [
    { name: "Low Risk", value: stats.risk_distribution.low, color: "#34d399" },
    { name: "Medium Risk", value: stats.risk_distribution.medium, color: "#fbbf24" },
    { name: "High Risk", value: stats.risk_distribution.high, color: "#f87171" },
  ];

  const getRiskIcon = (score) => {
    if (score < 30) return <TrendingDown className="h-4 w-4 text-emerald-400" />;
    if (score < 60) return <Minus className="h-4 w-4 text-amber-400" />;
    return <TrendingUp className="h-4 w-4 text-red-400" />;
  };

  const getRiskColor = (score) => {
    if (score < 30) return "text-emerald-400";
    if (score < 60) return "text-amber-400";
    return "text-red-400";
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="bg-slate-900/50 border-slate-800 animate-pulse">
              <CardContent className="p-6">
                <div className="h-20 bg-slate-800 rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="dashboard">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">Dashboard</h1>
        <p className="text-slate-400 mt-1">Medical AI analysis overview and statistics</p>
      </div>

      {/* Disclaimer Banner */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
        <AlertTriangle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm text-amber-200 font-medium">Medical AI Disclaimer</p>
          <p className="text-xs text-amber-400/80 mt-1">
            This system is for informational purposes only. All AI-generated analyses should be reviewed by qualified healthcare professionals. Never use this as a substitute for professional medical advice.
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="bg-slate-900/50 border-slate-800 hover:border-slate-700 transition-colors" data-testid="stat-patients">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">Total Patients</p>
                <p className="text-3xl font-bold text-slate-50 mt-2 tabular-nums">{stats.total_patients}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <Users className="h-6 w-6 text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800 hover:border-slate-700 transition-colors" data-testid="stat-records">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">Medical Records</p>
                <p className="text-3xl font-bold text-slate-50 mt-2 tabular-nums">{stats.total_records}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                <FileText className="h-6 w-6 text-emerald-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800 hover:border-slate-700 transition-colors" data-testid="stat-analyses">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">AI Analyses</p>
                <p className="text-3xl font-bold text-slate-50 mt-2 tabular-nums">{stats.total_analyses}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                <Brain className="h-6 w-6 text-purple-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/50 border-slate-800 hover:border-slate-700 transition-colors" data-testid="stat-risk">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-slate-500 font-medium">Avg Risk Score</p>
                <p className={`text-3xl font-bold mt-2 tabular-nums ${getRiskColor(stats.average_risk_score)}`}>
                  {stats.average_risk_score}
                </p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
                <Activity className="h-6 w-6 text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Distribution */}
        <Card className="bg-slate-900/50 border-slate-800" data-testid="risk-distribution-chart">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50">Risk Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.total_analyses > 0 ? (
              <div className="h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={riskData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {riskData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1e293b', 
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#f8fafc'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500">
                <p>No analysis data available</p>
              </div>
            )}
            <div className="flex justify-center gap-6 mt-4">
              {riskData.map((item) => (
                <div key={item.name} className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-xs text-slate-400">{item.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Analyses */}
        <Card className="bg-slate-900/50 border-slate-800" data-testid="recent-analyses">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-slate-50">Recent Analyses</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.recent_analyses.length > 0 ? (
              <div className="space-y-4">
                {stats.recent_analyses.map((analysis) => (
                  <div 
                    key={analysis.id} 
                    className="flex items-center justify-between p-3 rounded-lg bg-slate-800/50 border border-slate-700/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                        analysis.analysis_type === 'image' ? 'bg-blue-500/10' : 'bg-purple-500/10'
                      }`}>
                        {analysis.analysis_type === 'image' ? (
                          <Activity className="h-5 w-5 text-blue-400" />
                        ) : (
                          <FileText className="h-5 w-5 text-purple-400" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-200 capitalize">{analysis.analysis_type} Analysis</p>
                        <p className="text-xs text-slate-500">{analysis.findings?.length || 0} findings</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {getRiskIcon(analysis.risk_score)}
                      <span className={`text-sm font-semibold tabular-nums ${getRiskColor(analysis.risk_score)}`}>
                        {analysis.risk_score}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500">
                <p>No recent analyses</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
