import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import { Label } from "../components/ui/label";
import { ScrollArea } from "../components/ui/scroll-area";
import { MessageSquare, Send, Loader2, User, Bot, RefreshCw, AlertTriangle, FileText } from "lucide-react";

// Simple UUID v4 implementation
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Chat() {
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [includeRecords, setIncludeRecords] = useState(true);
  const [sessionId, setSessionId] = useState(() => uuidv4());
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    fetchPatients();
    loadChatHistory();
  }, [sessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const fetchPatients = async () => {
    try {
      const response = await axios.get(`${API}/patients`);
      setPatients(response.data);
    } catch (error) {
      console.error("Failed to fetch patients");
    }
  };

  const loadChatHistory = async () => {
    try {
      const response = await axios.get(`${API}/chat/history/${sessionId}`);
      setMessages(response.data);
    } catch (error) {
      console.error("Failed to load chat history");
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || sending) return;

    const userMessage = {
      id: uuidv4(),
      role: "user",
      content: input,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setSending(true);

    try {
      const response = await axios.post(`${API}/chat`, {
        session_id: sessionId,
        message: input,
        patient_id: selectedPatient || null,
        include_records: includeRecords
      });

      const assistantMessage = {
        id: response.data.message_id,
        role: "assistant",
        content: response.data.response,
        created_at: new Date().toISOString()
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      toast.error("Failed to send message");
      // Remove the user message if sending failed
      setMessages(prev => prev.filter(m => m.id !== userMessage.id));
      setInput(userMessage.content);
    } finally {
      setSending(false);
    }
  };

  const startNewSession = async () => {
    await axios.delete(`${API}/chat/session/${sessionId}`);
    setSessionId(uuidv4());
    setMessages([]);
    toast.success("New chat session started");
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col" data-testid="chat-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-50 font-['Manrope'] tracking-tight">AI Chat</h1>
          <p className="text-slate-400 mt-1">Ask questions about medical records and analyses</p>
        </div>
        <Button
          variant="outline"
          className="border-slate-700 hover:bg-slate-800"
          onClick={startNewSession}
          data-testid="new-chat-button"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          New Session
        </Button>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 mb-6">
        <AlertTriangle className="h-5 w-5 text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-amber-400/80">
          This AI assistant provides information for educational purposes only. It cannot diagnose, prescribe, or replace professional medical advice.
        </p>
      </div>

      {/* Chat Container */}
      <Card className="flex-1 bg-slate-900/50 border-slate-800 flex flex-col overflow-hidden">
        {/* Settings Bar */}
        <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-slate-800 bg-slate-900/30">
          <div className="flex-1">
            <Select value={selectedPatient} onValueChange={setSelectedPatient}>
              <SelectTrigger className="bg-slate-950 border-slate-800" data-testid="chat-patient-select">
                <SelectValue placeholder="Select patient for context (optional)" />
              </SelectTrigger>
              <SelectContent className="bg-slate-900 border-slate-800">
                <SelectItem value="">No patient selected</SelectItem>
                {patients.map((patient) => (
                  <SelectItem key={patient.id} value={patient.id}>
                    {patient.name} ({patient.anonymous_id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="include-records"
              checked={includeRecords}
              onCheckedChange={setIncludeRecords}
              data-testid="include-records-switch"
            />
            <Label htmlFor="include-records" className="text-sm text-slate-400 flex items-center gap-1">
              <FileText className="h-4 w-4" />
              Include Records
            </Label>
          </div>
        </div>

        {/* Messages Area */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="h-16 w-16 rounded-xl bg-blue-500/10 flex items-center justify-center mb-4">
                  <MessageSquare className="h-8 w-8 text-blue-400" />
                </div>
                <h3 className="text-lg font-semibold text-slate-200">Start a Conversation</h3>
                <p className="text-sm text-slate-500 max-w-md mt-2">
                  Ask questions about medical findings, request summaries, or get explanations about uploaded records.
                </p>
                <div className="flex flex-wrap gap-2 mt-6 justify-center">
                  {[
                    "Summarize the patient's latest analysis",
                    "What are the risk factors identified?",
                    "Explain the imaging findings"
                  ].map((prompt) => (
                    <Button
                      key={prompt}
                      variant="outline"
                      size="sm"
                      className="text-xs border-slate-700 hover:bg-slate-800 text-slate-400"
                      onClick={() => setInput(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {message.role === "assistant" && (
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                      <Bot className="h-5 w-5 text-blue-400" />
                    </div>
                  )}
                  <div
                    className={`max-w-[80%] rounded-xl px-4 py-3 ${
                      message.role === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-800 text-slate-200 border border-slate-700"
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.content}</p>
                  </div>
                  {message.role === "user" && (
                    <div className="h-8 w-8 rounded-lg bg-slate-700 flex items-center justify-center flex-shrink-0">
                      <User className="h-5 w-5 text-slate-300" />
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div className="flex gap-3 justify-start">
                <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                  <Bot className="h-5 w-5 text-blue-400" />
                </div>
                <div className="bg-slate-800 text-slate-200 border border-slate-700 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                    <span className="text-sm text-slate-400">Thinking...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={scrollRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/30">
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask about medical records, findings, or analyses..."
              className="bg-slate-950 border-slate-800 flex-1"
              disabled={sending}
              data-testid="chat-input"
            />
            <Button
              onClick={sendMessage}
              disabled={!input.trim() || sending}
              className="bg-blue-600 hover:bg-blue-500"
              data-testid="send-button"
            >
              {sending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

// Simple UUID v4 implementation
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}
