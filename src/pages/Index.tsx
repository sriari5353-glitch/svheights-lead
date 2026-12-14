import React, { useEffect, useMemo, useState } from "react";
import { CRMProvider, useCRM, type WhatsAppProgressStatus } from "@/context/CRMContext";
import type { Feedback, Lead, LeadSource, LeadStatus, Reminder } from "@/types/crm";
import { buildReminderActivityFeed } from "@/utils/reminderActivity";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { CalendarDays, Filter, MessageSquare, Plus, Search, Trash2, Users, LogOut, Edit, Calendar as CalendarIcon, UserPlus, ChevronDown, ChevronRight, Phone, MessageCircle, Star, Clock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "react-day-picker";
import { format } from "date-fns";
import DoubleConfirmDelete from "@/components/DoubleConfirmDelete";
import Diary from "@/components/Diary";
import Notes from "@/components/Notes";
import RemindersSection from "@/components/RemindersSection";
import { LeadForm } from "@/components/LeadForm";
import DataUpload, { DownloadDataButton } from "@/components/DataUpload";
import LeadCategorySelect from "@/components/LeadCategorySelect";
import { ratingToCategory, categoryBadgeClasses } from "@/utils/ratingUtils";
import {
  getWhatsAppLinkProps,
  filterLeadsByWhatsAppCategories,
  getWhatsAppBroadcastCategories,
  personalizeWhatsAppMessage,
  WHATSAPP_BROADCAST_CATEGORIES,
  type WhatsAppBroadcastCategory,
} from "@/utils/whatsappUtils";
import { supabase } from "@/integrations/supabase/client";

// Options
const SOURCE_OPTIONS: LeadSource[] = ["Walk-in", "Referral", "Social Media", "Other"];
const FEEDBACK_OPTIONS: Feedback[] = ["Prospect", "Follow-up", "Visited", "Rejected"];

function useSEO() {
  useEffect(() => {
    document.title = "anyacrm.site";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", "Simple, clean CRM to track real estate leads, reminders, and WhatsApp campaigns for anyacrm.site.");

    // JSON-LD
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "anyacrm.site",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: "Lead tracking CRM for real estate with reminders and WhatsApp bulk messaging."
    });
    document.head.appendChild(script);
    return () => {
      document.head.removeChild(script);
    };
  }, []);
}

function Metrics({ onToggleFilter, selectedFilters }: {onToggleFilter: (filter: Feedback | "ALL") => void;selectedFilters: (Feedback | "ALL")[];}) {
  const { getCounts } = useCRM();
  const counts = getCounts();
  const metrics = [
  { id: "ALL" as const, title: "Total Leads", value: counts.total, color: "bg-primary text-primary-foreground" },
  { id: "Prospect" as const, title: "Prospects", value: counts.prospect, color: "bg-accent text-accent-foreground" },
  { id: "Follow-up" as const, title: "Follow-up", value: counts.followup, color: "bg-warning text-warning-foreground" },
  { id: "Visited" as const, title: "Visited", value: counts.visited, color: "bg-success text-success-foreground" },
  { id: "Rejected" as const, title: "Rejected", value: counts.rejected, color: "bg-destructive text-destructive-foreground" }];


  return (
    <section className="space-y-6">
      {/* Circular Metrics */}
      <div className="flex flex-wrap items-center justify-center gap-6 md:gap-8">
        {metrics.map((metric) => {
          const isSelected = selectedFilters.includes(metric.id);
          return (
            <div
              key={metric.title}
              className="flex flex-col items-center cursor-pointer group"
              role="button"
              tabIndex={0}
              onClick={() => onToggleFilter(metric.id)}
              onKeyDown={(e) => {if (e.key === "Enter") onToggleFilter(metric.id);}}>

              <div className={`w-16 h-16 md:w-20 md:h-20 rounded-full ${metric.color} flex items-center justify-center shadow-lg transition-all duration-200 group-hover:scale-110 group-hover:shadow-xl relative ${isSelected ? 'ring-4 ring-primary ring-offset-2' : ''}`}>
                <span className="text-lg md:text-2xl font-bold">{metric.value}</span>
                {isSelected &&
                <div className="absolute -top-1 -right-1 w-6 h-6 bg-primary rounded-full flex items-center justify-center">
                    <svg className="w-4 h-4 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                }
              </div>
              <span className="text-xs md:text-sm text-muted-foreground mt-2 text-center font-medium">{metric.title}</span>
            </div>);

        })}
      </div>
      
    </section>);

}


function getFeedbackBadge(feedback?: Feedback) {
  if (!feedback) return null;
  const map: Record<string, any> = {
    Prospect: "accent",
    "Follow-up": "warning",
    Visited: "success",
    Rejected: "destructive"
  };
  return <Badge variant={map[feedback]}>{feedback}</Badge>;
}

function QuickNoteCreate() {
  const [quickNote, setQuickNote] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);

  const handleSubmit = () => {
    if (!quickNote.trim()) return;

    // Get today's key
    const todayKey = format(new Date(), "yyyy-MM-dd");

    // Add to today's diary
    try {
      const existing = JSON.parse(localStorage.getItem("svh_day_diary_v1") || "{}");
      const currentText = existing[todayKey]?.text || "";
      const newText = currentText ? `${currentText}\n\n• ${quickNote}` : `• ${quickNote}`;

      existing[todayKey] = {
        text: newText,
        updatedAt: new Date().toISOString()
      };

      localStorage.setItem("svh_day_diary_v1", JSON.stringify(existing));

      setQuickNote("");
      setIsExpanded(false);

      toast({
        title: "Note added",
        description: "Quick note saved to today's diary"
      });

      // Trigger a re-render of the CalendarNotesCard
      window.dispatchEvent(new Event('storage'));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save note",
        variant: "destructive"
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <Card className="shadow-sm mb-4">
      <CardContent className="pt-4">
        <div className="flex items-start gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-8 w-8 p-0 mt-1">

            <ChevronRight className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
          </Button>
          <div className="flex-1">
            {isExpanded ?
            <div className="space-y-2">
                <Textarea
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Quick note... (Ctrl+Enter to save)"
                rows={3}
                onKeyDown={handleKeyDown}
                autoFocus />

                <div className="flex justify-end gap-2">
                  <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsExpanded(false)}>

                    Cancel
                  </Button>
                  <Button
                  size="sm"
                  onClick={handleSubmit}
                  disabled={!quickNote.trim()}>

                    Add Note
                  </Button>
                </div>
              </div> :

            <Input
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Quick note..."
              onFocus={() => setIsExpanded(true)}
              className="bg-muted/50" />

            }
          </div>
        </div>
      </CardContent>
    </Card>);

}

function CalendarNotesCard() {
  const LS_KEY = "svh_day_diary_v1";
  const [date, setDate] = useState<Date>(new Date());
  const [diary, setDiary] = useState<Record<string, {text: string;updatedAt?: string;}>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      const out: Record<string, {text: string;updatedAt?: string;}> = {};
      for (const k in raw) {
        const v = (raw as any)[k];
        if (Array.isArray(v)) out[k] = { text: v.join("\n") };else
        if (v && typeof v === "object" && "text" in v) out[k] = v as {text: string;updatedAt?: string;};else
        out[k] = { text: String(v ?? "") };
      }
      return out;
    } catch {
      return {};
    }
  });
  const key = format(date, "yyyy-MM-dd");
  const [text, setText] = useState<string>(diary[key]?.text || "");
  const [saving, setSaving] = useState<boolean>(false);

  // Listen for storage events to update when quick notes are added
  useEffect(() => {
    const handleStorageChange = () => {
      try {
        const updated = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
        setDiary(updated);
      } catch {}
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Persist entire diary when changed
  useEffect(() => {
    try {localStorage.setItem(LS_KEY, JSON.stringify(diary));} catch {}
  }, [diary]);

  // Load entry when date changes or diary updates
  useEffect(() => {
    setText(diary[key]?.text || "");
  }, [key, diary]);

  // Debounced autosave
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSaving(true);
      setDiary((d) => ({ ...d, [key]: { text, updatedAt: new Date().toISOString() } }));
      setSaving(false);
    }, 600);
    return () => clearTimeout(t);
  }, [text, key]);

  const save = () => {
    setSaving(true);
    setDiary((d) => ({ ...d, [key]: { text, updatedAt: new Date().toISOString() } }));
    setSaving(false);
    toast({ title: "Saved", description: "Your notes have been saved successfully" });
  };

  const lastSaved = diary[key]?.updatedAt ? format(new Date(diary[key]!.updatedAt!), "p") : undefined;

  return (
    <Card className="shadow-sm">
      <CardContent className="space-y-2 pt-6">
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="justify-start">
                <CalendarDays className="h-4 w-4 mr-2" />
                {format(date, "LLL d")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={date}
                onSelect={(d) => d && setDate(d)}
                initialFocus
                className="p-3 pointer-events-auto" />

            </PopoverContent>
          </Popover>
          <Badge variant={saving ? "secondary" : "default"}>{saving ? "Saving..." : lastSaved ? `Saved ${lastSaved}` : "Not saved"}</Badge>
        </div>
        <Textarea
          rows={6}
          placeholder="Write today's updates, meetings, follow-ups, ideas..."
          value={text}
          onChange={(e) => setText(e.target.value)} />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{text.length} chars</span>
          <Button size="sm" onClick={save}>Save</Button>
        </div>
      </CardContent>
    </Card>);

}

function CreateReminderDialog({
  leadId,
  leadName



}: {leadId: string;leadName: string;}) {
  const { addReminder } = useCRM();
  const [open, setOpen] = useState(false);
  const [reminderText, setReminderText] = useState("");
  const [reminderDateTime, setReminderDateTime] = useState<Date | undefined>(undefined);
  const [timeChanged, setTimeChanged] = useState(false);

  const handleCreateReminder = async () => {
    if (!reminderDateTime) {
      toast({
        title: "Select date and time first",
        description: "Please pick a date and time for the reminder",
        variant: "destructive"
      });
      return;
    }

    const message = reminderText.trim() || `Follow up with ${leadName}`;

    try {
      await addReminder({
        leadId,
        datetime: reminderDateTime.toISOString(),
        message
      });
      toast({
        title: "Reminder created",
        description: "Reminder has been added successfully"
      });
      setOpen(false);
      setReminderText("");
      setReminderDateTime(undefined);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create reminder",
        variant: "destructive"
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex-1">
          Create Reminder
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Reminder - {leadName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-2">
            <Label>Select Date</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="justify-start flex-1">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {reminderDateTime ? format(reminderDateTime, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={reminderDateTime}
                    onSelect={(date) => {
                      if (date) {
                        // Keep existing time if already set, otherwise default to 9:00 AM
                        const newDate = new Date(date);
                        if (reminderDateTime) {
                          newDate.setHours(reminderDateTime.getHours(), reminderDateTime.getMinutes(), 0, 0);
                        } else {
                          newDate.setHours(9, 0, 0, 0);
                        }
                        setReminderDateTime(newDate);
                      }
                    }}
                    initialFocus
                    className="p-3 pointer-events-auto" />

                </PopoverContent>
              </Popover>
              
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="px-3">
                    <Clock className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-4 bg-background border z-50" align="start">
                  <div className="space-y-3">
                    <Label>Select Time (Optional)</Label>
                    <Input
                      type="time"
                      value={reminderDateTime ? format(reminderDateTime, "HH:mm") : "09:00"}
                      onChange={(e) => {
                        const [hours, minutes] = e.target.value.split(':').map(Number);
                        const newDate = reminderDateTime ? new Date(reminderDateTime) : new Date();
                        newDate.setHours(hours, minutes, 0, 0);
                        setReminderDateTime(newDate);
                        setTimeChanged(true);
                      }}
                      className="bg-background" />

                    {timeChanged &&
                    <Button
                      className="w-full"
                      onClick={() => {
                        setTimeChanged(false);
                        toast({ title: "Time saved", description: "Reminder time has been set" });
                      }}>

                        Save Time
                      </Button>
                    }
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          
          <div className="grid gap-2">
            <Label>Reminder Text</Label>
            <Textarea
              value={reminderText}
              onChange={(e) => setReminderText(e.target.value)}
              rows={3}
              placeholder={`Follow up with ${leadName}`} />

          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateReminder}>
            Create Reminder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);

}

function NotesCalendarDialog({
  leadId,
  leadName,
  currentNotes,
  onSave





}: {leadId: string;leadName: string;currentNotes: string;onSave: (notes: string) => void;}) {
  const { addReminder, leads, updateLead } = useCRM();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [notes, setNotes] = useState(currentNotes);

  useEffect(() => {
    setNotes(currentNotes);
  }, [currentNotes, open]);

  const handleDateSelect = (date: Date | undefined) => {
    setSelectedDate(date);
    if (date) {
      // Auto-add date to notes when selected
      const dateStr = format(date, "PPP");
      const dateNote = `📅 ${dateStr}`;

      // Check if this date is already in notes to avoid duplicates
      if (!notes.includes(dateNote)) {
        const updatedNotes = notes ? `${notes}\n\n${dateNote}` : dateNote;
        setNotes(updatedNotes);
      }
    }
  };

  const handleSaveToDiary = async () => {
    if (!selectedDate || !user) {
      toast({
        title: "Error",
        description: "Please select a date and ensure you are logged in",
        variant: "destructive"
      });
      return;
    }

    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const diaryNote = `Follow-up with ${leadName}:\n${notes}`;

    try {
      // Get existing diary content for the date from Supabase
      const { data: existingEntry, error: fetchError } = await supabase.
      from("diary").
      select("content").
      eq("user_id", user.id).
      eq("date", dateStr).
      maybeSingle();

      if (fetchError) {
        console.error("Error fetching existing diary entry:", fetchError);
        toast({
          title: "Error",
          description: "Failed to check existing diary entry",
          variant: "destructive"
        });
        return;
      }

      // Prepare the new content
      const newContent = existingEntry?.content ?
      `${existingEntry.content}\n\n${diaryNote}` :
      diaryNote;

      // Save to Supabase diary table
      const { error: upsertError } = await supabase.
      from("diary").
      upsert({
        user_id: user.id,
        date: dateStr,
        content: newContent,
        updated_at: new Date().toISOString()
      }, {
        onConflict: "user_id,date"
      });

      if (upsertError) {
        console.error("Error saving to diary:", upsertError);
        toast({
          title: "Error",
          description: "Failed to save to diary",
          variant: "destructive"
        });
        return;
      }

      toast({
        title: "Saved to diary",
        description: `Entry added to diary for ${format(selectedDate, "PPP")}`
      });
    } catch (error) {
      console.error("Unexpected error saving to diary:", error);
      toast({
        title: "Error",
        description: "Failed to save to diary",
        variant: "destructive"
      });
    }
  };

  const handleSave = async () => {
    onSave(notes);
    setOpen(false);
    setSelectedDate(undefined);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
          <CalendarIcon className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Date to Notes - {leadName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-2">
            <Label>Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder="Add your notes here..." />

          </div>
          
          <div className="grid gap-2">
            <Label>Select Date</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="justify-start flex-1">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={handleDateSelect}
                    initialFocus
                    className="p-3 pointer-events-auto" />

                </PopoverContent>
              </Popover>
              <CreateReminderDialog
                leadId={leadId}
                leadName={leadName} />

            </div>
          </div>

          <div className="flex gap-2">
            <Select
              value={leads.find((l) => l.id === leadId)?.feedback || undefined}
              onValueChange={(value) => {
                const lead = leads.find((l) => l.id === leadId);
                if (lead) {
                  updateLead({ ...lead, feedback: value as Feedback });
                  toast({ title: "Feedback updated", description: `Updated to ${value}` });
                }
              }}>

              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Feedback" />
              </SelectTrigger>
              <SelectContent>
                {FEEDBACK_OPTIONS.map((option) =>
                <SelectItem key={option} value={option}>{option}</SelectItem>
                )}
              </SelectContent>
            </Select>
            
            <div className="flex items-center">
              <LeadCategorySelect
                rating={leads.find((l) => l.id === leadId)?.rating || 0}
                onCategoryChange={(rating, category) => {
                  const lead = leads.find((l) => l.id === leadId);
                  if (lead) {
                    updateLead({ ...lead, rating });
                    toast({ title: "Category updated", description: `Marked as ${category}` });
                  }
                }}
                size="sm" />

            </div>
          </div>

          {selectedDate &&
          <div className="flex gap-2">
              <Select
              value={leads.find((l) => l.id === leadId)?.feedback || undefined}
              onValueChange={(value) => {
                const lead = leads.find((l) => l.id === leadId);
                if (lead) {
                  updateLead({ ...lead, feedback: value as Feedback });
                  toast({ title: "Feedback updated", description: `Updated to ${value}` });
                }
              }}>

                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Feedback" />
                </SelectTrigger>
                <SelectContent>
                  {FEEDBACK_OPTIONS.map((option) =>
                <SelectItem key={option} value={option}>{option}</SelectItem>
                )}
                </SelectContent>
              </Select>
            </div>
          }
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            Save Notes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);

}

function parseTimestampedNotes(notes: string) {
  if (!notes.trim()) return [];

  // Split by double newlines to avoid regex lookahead issues on iPhone/Safari
  const entries = notes.split(/\n\n/).filter((entry) => entry.trim());

  return entries.map((entry) => {
    const match = entry.match(/^(\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M):\s*([\s\S]*)$/);
    if (match) {
      // Parse d/M/yyyy format manually since JS Date expects M/d/yyyy
      const parts = match[1].match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}), (.+)$/);
      let parsedDate: Date;
      if (parts) {
        // Try as d/M/yyyy first, fall back to native parsing
        parsedDate = new Date(`${parts[2]}/${parts[1]}/${parts[3]}, ${parts[4]}`);
        if (isNaN(parsedDate.getTime())) {
          parsedDate = new Date(match[1]);
        }
      } else {
        parsedDate = new Date(match[1]);
      }
      return {
        timestamp: match[1],
        content: match[2].trim(),
        date: isNaN(parsedDate.getTime()) ? new Date(0) : parsedDate
      };
    }
    // If no timestamp found, treat as legacy note
    return {
      timestamp: '',
      content: entry.trim(),
      date: new Date(0) // Very old date for sorting
    };
  }).sort((a, b) => b.date.getTime() - a.date.getTime()); // Latest first
}

// Newest note first, entries separated by a blank line (shared by Contacts and Reminders).
function prependTimestampedNote(existingNotes: string | undefined, newNote: string) {
  const timestamp = format(new Date(), "d/M/yyyy, h:mm:ss a");
  const timestampedNote = `${timestamp}: ${newNote.trim()}`;
  return existingNotes ? `${timestampedNote}\n\n${existingNotes}` : timestampedNote;
}

// The saved contact shown under a reminder: same data, links and actions as the Contacts list.
function ReminderContactProfile({ leadId, reminder }: {leadId: string;reminder?: Reminder;}) {
  const { leads, updateLead, deleteLead } = useCRM();
  const [editOpen, setEditOpen] = useState(false);
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) {
    return <div className="text-sm text-muted-foreground">This contact is no longer saved.</div>;
  }

  const notes = parseTimestampedNotes(lead.notes || "");
  const showDate = (value: string | undefined, pattern: string) => {
    if (!value) return "—";
    const d = new Date(value);
    return isNaN(d.getTime()) ? "—" : format(d, pattern);
  };
  const labelClass = "text-xs uppercase tracking-wide text-muted-foreground";

  return (
    <div className="space-y-3 text-sm" data-testid="reminder-contact-profile">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className={labelClass}>Contact Name</div>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-success hover:bg-success/10">
              <a {...getWhatsAppLinkProps(lead.phone, `Hello ${lead.name}`)}
                title="Message on WhatsApp" aria-label={`Message ${lead.name} on WhatsApp`}>
                <MessageSquare className="h-4 w-4" />
              </a>
            </Button>
            <a {...getWhatsAppLinkProps(lead.phone)}
              className="text-base font-semibold hover:underline" title="Open WhatsApp chat">{lead.name}</a>
          </div>
          <div className={labelClass}>Mobile Number</div>
          <div className="flex items-center gap-1">
            <span className="font-medium">{lead.phone}</span>
            <button
              type="button"
              onClick={() => window.open(`tel:${lead.phone}`, '_self')}
              className="p-1 hover:bg-primary/10 rounded transition-colors"
              title="Call" aria-label={`Call ${lead.name}`}>
              <Phone className="h-4 w-4 text-primary" />
            </button>
            <Button asChild variant="ghost" size="icon" className="h-6 w-6 text-success hover:bg-success/10">
              <a {...getWhatsAppLinkProps(lead.phone)}
                title="WhatsApp" aria-label={`Open WhatsApp chat with ${lead.name}`}>
                <MessageCircle className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>Edit Contact</Button>
          <DoubleConfirmDelete onDelete={() => deleteLead(lead.id)} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <div className={labelClass}>Category</div>
          <LeadCategorySelect
            rating={lead.rating || 0}
            onCategoryChange={(rating, category) => {
              updateLead({ ...lead, rating });
              toast({ title: "Category updated", description: `Marked as ${category}` });
            }}
            size="sm" />
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Feedback</div>
          <Select
            value={lead.feedback || undefined}
            onValueChange={(value) => {
              updateLead({ ...lead, feedback: value as Feedback });
              toast({ title: "Feedback updated", description: `Updated to ${value}` });
            }}>
            <SelectTrigger className="h-8 w-[140px]" aria-label="Feedback">
              <SelectValue placeholder="Feedback" />
            </SelectTrigger>
            <SelectContent>
              {FEEDBACK_OPTIONS.map((option) =>
              <SelectItem key={option} value={option}>{option}</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Current Status</div>
          <div className="font-medium">{lead.status || "—"}</div>
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Lead Source</div>
          <div className="font-medium">{lead.source || "—"}</div>
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Lead Date</div>
          <div className="font-medium">{showDate(lead.leadDate, "PPP")}</div>
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Created Date</div>
          <div className="font-medium">{showDate(lead.createdAt, "PPp")}</div>
        </div>
        <div className="space-y-1">
          <div className={labelClass}>Last Edited Date</div>
          <div className="font-medium">{showDate(lead.updatedAt, "PPp")}</div>
        </div>
      </div>

      {lead.sourceDetails &&
      <div className="space-y-1">
          <div className={labelClass}>Additional Details</div>
          <div className="font-highlight font-bold text-foreground whitespace-pre-wrap break-words">{lead.sourceDetails}</div>
        </div>
      }

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <div className={labelClass}>Saved Notes</div>
          <NotesCalendarDialog
            leadId={lead.id}
            leadName={lead.name}
            currentNotes=""
            onSave={(newNotes) => {
              if (newNotes.trim()) updateLead({ ...lead, notes: prependTimestampedNote(lead.notes, newNotes) });
            }} />
        </div>
        {notes.length === 0 ?
        <div className="text-muted-foreground">No notes</div> :
        <div className="max-h-60 overflow-y-auto space-y-1">
            {notes.map((note, index) =>
          <div key={index} className="border-l-2 border-foreground pl-2 py-1">
                {note.timestamp &&
            <div className="text-xs text-primary font-medium mb-1">{note.timestamp}</div>
            }
                <div className="font-highlight font-bold text-foreground whitespace-pre-wrap break-words">{note.content}</div>
              </div>
          )}
          </div>
        }
      </div>

      {(() => {
        const feed = buildReminderActivityFeed(reminder, lead, notes);
        return (
          <div className="space-y-1" data-testid="reminder-activity-history">
            <div className={labelClass}>Activity History</div>
            <div className="max-h-60 overflow-y-auto space-y-2 rounded-md border p-2">
              {feed.map((item, index) =>
              <div key={item.key} className="border-l-2 border-foreground pl-2">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold">{item.label}</span>
                    {index === 0 && <Badge variant="secondary" className="text-[10px]">Latest</Badge>}
                    <span className="text-xs text-muted-foreground">{item.at ? format(item.at, "d MMM yyyy, h:mm a") : "Time not recorded"}</span>
                  </div>
                  {item.details.map((detail) =>
                <div key={detail} className="text-xs text-muted-foreground">{detail}</div>
                )}
                  {item.note &&
                <div className="font-highlight font-bold text-foreground whitespace-pre-wrap break-words">{item.note}</div>
                }
                </div>
              )}
            </div>
          </div>);
      })()}

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent
          className="sm:max-w-xl max-h-[90vh]"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Edit Lead</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] pr-4">
            <LeadForm
              onSuccess={() => setEditOpen(false)}
              initialData={{
                name: lead.name,
                phone: lead.phone,
                source: lead.source,
                sourceDetails: lead.sourceDetails,
                status: lead.status,
                notes: lead.notes,
                feedback: lead.feedback,
                leadDate: lead.leadDate
              }}
              isEditing
              leadId={lead.id} />
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>);

}

function ContactsSection({ activeFeedbacks, selectedLeadId }: {activeFeedbacks: (Feedback | "ALL")[];selectedLeadId?: string;}) {
  const { leads, deleteLead, updateLead } = useCRM();
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [src, setSrc] = useState<LeadSource | undefined>(undefined);
  const [fb, setFb] = useState<Feedback | undefined>(undefined);
  const [ratingFilter, setRatingFilter] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const handleRatingChange = (leadId: string, newRating: number) => {
    const lead = leads.find((l) => l.id === leadId);
    if (lead) {
      updateLead({
        ...lead,
        rating: newRating
      });
    }
  };

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Lead | undefined>(undefined);

  useEffect(() => {
    if (activeFeedbacks.length > 0) {
      // If "ALL" is selected or multiple feedbacks are selected, clear the filter
      if (activeFeedbacks.includes("ALL") || activeFeedbacks.length > 1) {
        setFb(undefined);
      } else {
        setFb(activeFeedbacks[0] as Feedback);
      }
    } else {
      setFb(undefined);
    }
  }, [activeFeedbacks]);

  // Auto-expand and scroll to selected lead
  useEffect(() => {
    if (selectedLeadId) {
      setExpandedRows((prev) => ({ ...prev, [selectedLeadId]: true }));
      // Scroll to the lead after a short delay to ensure it's rendered
      setTimeout(() => {
        const element = document.getElementById(`lead-${selectedLeadId}`);
        element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [selectedLeadId]);

  // Expandable search: auto-focus when expanded, collapse on outside click
  useEffect(() => {
    if (isSearchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (
        isSearchExpanded &&
        search === "" &&
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isSearchExpanded, search]);

  const filtered = useMemo(() => {
    return leads
      .filter((l) => {
        const q = search.toLowerCase();
        const qMatch = !q || l.name.toLowerCase().includes(q) || l.phone.includes(q);
        const srcMatch = !src || l.source === src;

        // Multi-select feedback filter
        const fbMatch = activeFeedbacks.length === 0 ||
        activeFeedbacks.includes("ALL") ||
        activeFeedbacks.some((filter) => filter === l.feedback);

        const ratingMatch = !ratingFilter || (() => {
          const category = ratingToCategory(l.rating);
          switch (ratingFilter) {
            case "Cold":return category === "Cold";
            case "Warm":return category === "Warm";
            case "Hot":return category === "Hot";
            case "unrated":return category === null;
            default:return true;
          }
        })();

        const dateMatch = !dateRange?.from || (() => {
          const raw = l.leadDate || l.createdAt;
          if (!raw) return false;
          const d = new Date(raw);
          if (isNaN(d.getTime())) return false;
          const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          const from = new Date(dateRange.from!.getFullYear(), dateRange.from!.getMonth(), dateRange.from!.getDate()).getTime();
          const toBase = dateRange.to ?? dateRange.from!;
          const to = new Date(toBase.getFullYear(), toBase.getMonth(), toBase.getDate()).getTime();
          return day >= from && day <= to;
        })();

        return qMatch && srcMatch && fbMatch && ratingMatch && dateMatch;
      })
      .sort((a, b) => {
        const aMissing = !a.leadDate;
        const bMissing = !b.leadDate;
        if (aMissing && !bMissing) return -1;
        if (!aMissing && bMissing) return 1;
        return 0;
      });
  }, [leads, search, src, activeFeedbacks, ratingFilter, dateRange]);

  const allSelected = filtered.length > 0 && filtered.every((l) => selection[l.id]);
  const toggleAll = (v: boolean) => {
    const n: Record<string, boolean> = { ...selection };
    filtered.forEach((l) => n[l.id] = v);
    setSelection(n);
  };

  const selectedIds = Object.keys(selection).filter((id) => selection[id]);

  const handleNotesUpdate = (leadId: string, newNotes: string) => {
    const lead = leads.find((l) => l.id === leadId);
    if (lead && newNotes.trim()) {
      updateLead({ ...lead, notes: prependTimestampedNote(lead.notes, newNotes) });
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="relative flex items-center gap-2" ref={searchContainerRef}>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 shrink-0"
            onClick={() => setIsSearchExpanded(true)}
            aria-label="Search leads"
          >
            <Search className="h-4 w-4" />
          </Button>
          {isSearchExpanded && (
            <div className="absolute left-0 top-0 z-50 flex items-center gap-2 rounded-md border bg-background shadow-lg p-1 pl-2 w-[min(560px,calc(100vw-2rem))] animate-in fade-in zoom-in-95 duration-200">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Search by name or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 min-w-0 border-0 shadow-none focus-visible:ring-0"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearch("");
                    setIsSearchExpanded(false);
                  }
                }}
              />
              {search && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 shrink-0"
                  onClick={() => {
                    setSearch("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                >
                  <span className="text-muted-foreground text-xs">✕</span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 shrink-0"
                onClick={() => {
                  setSearch("");
                  setIsSearchExpanded(false);
                }}
                aria-label="Close search"
              >
                <span className="text-muted-foreground text-xs">×</span>
              </Button>
            </div>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1">
                <Filter className="h-4 w-4" />
                Filters
                <ChevronRight className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-4" align="start">
              <div className="flex flex-col gap-3 min-w-[200px]">
                <Select value={src} onValueChange={(v) => setSrc(v === "ALL" ? undefined : v as LeadSource)}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Source" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    {SOURCE_OPTIONS.map((s) =>
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                <Select value={fb} onValueChange={(v) => setFb(v === "ALL" ? undefined : v as Feedback)}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Feedback" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    {FEEDBACK_OPTIONS.map((s) =>
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                <Select value={ratingFilter} onValueChange={(v) => setRatingFilter(v === "ALL" ? undefined : v)}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    <SelectItem value="Cold">Cold</SelectItem>
                    <SelectItem value="Warm">Warm</SelectItem>
                    <SelectItem value="Hot">Hot</SelectItem>
                    <SelectItem value="unrated">Uncategorized</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-1">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal">
                        <CalendarIcon className="h-4 w-4 mr-2 shrink-0" />
                        <span className="truncate">
                          {dateRange?.from
                            ? dateRange.to && dateRange.to.getTime() !== dateRange.from.getTime()
                              ? `${format(dateRange.from, "LLL d, yyyy")} – ${format(dateRange.to, "LLL d, yyyy")}`
                              : format(dateRange.from, "LLL d, yyyy")
                            : "Date Range"}
                        </span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="range"
                        selected={dateRange}
                        onSelect={setDateRange}
                        numberOfMonths={1}
                        initialFocus
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                  {dateRange?.from && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 shrink-0"
                      onClick={() => setDateRange(undefined)}
                      aria-label="Clear date filter"
                    >
                      <span className="text-muted-foreground text-xs">✕</span>
                    </Button>
                  )}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center gap-2">
          
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="shrink-0"><UserPlus className="h-4 w-4" /> Add Lead</Button>
            </DialogTrigger>
            <DialogContent
              className="sm:max-w-xl max-h-[90vh]"
              onInteractOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => e.preventDefault()}>

              <DialogHeader>
                <DialogTitle>{editing ? "Edit Lead" : "Add Lead"}</DialogTitle>
              </DialogHeader>
              <ScrollArea className="max-h-[60vh] pr-4">
                <LeadForm
                  onSuccess={() => {
                    setOpen(false);
                    setEditing(undefined);
                  }}
                  initialData={editing ? {
                    name: editing.name,
                    phone: editing.phone,
                    source: editing.source,
                    sourceDetails: editing.sourceDetails,
                    status: editing.status,
                    notes: editing.notes,
                    feedback: editing.feedback,
                    leadDate: editing.leadDate
                  } : undefined}
                  isEditing={!!editing}
                  leadId={editing?.id} />

              </ScrollArea>
            </DialogContent>
          </Dialog>
          <DownloadDataButton />
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                 <TableRow>
                   <TableHead className="w-10"><Checkbox checked={allSelected} onCheckedChange={(v) => toggleAll(Boolean(v))} /></TableHead>
                   <TableHead>Name</TableHead>
                   <TableHead className="min-w-[200px] md:min-w-[300px]">
                     <div className="flex items-center gap-2">
                       Notes
                       <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                     </div>
                   </TableHead>
                   <TableHead className="hidden lg:table-cell">Category</TableHead>
                   <TableHead className="hidden lg:table-cell">Feedback</TableHead>
                   <TableHead className="text-right">Actions</TableHead>
                 </TableRow>
              </TableHeader>
              <TableBody>
                 {filtered.map((l) =>
                <React.Fragment key={l.id}>
                     <TableRow
                    key={l.id}
                    id={`lead-${l.id}`}
                    className={!l.leadDate ? "bg-warning/15 border-l-4 border-warning" : selectedLeadId === l.id ? "bg-primary/10" : ""}>

                       <TableCell><Checkbox checked={!!selection[l.id]} onCheckedChange={(v) => setSelection((s) => ({ ...s, [l.id]: Boolean(v) }))} /></TableCell>
                         <TableCell className="font-medium">
                           <div className="flex items-start gap-3">
                             <div className="flex-1">
                               <div className="flex items-center gap-1">
                                 <Button asChild variant="ghost" size="icon"
                                   className="h-6 w-6 shrink-0 text-success hover:bg-success/10">
                                   <a {...getWhatsAppLinkProps(l.phone, `Hello ${l.name}`)}
                                     title="Message on WhatsApp" aria-label={`Message ${l.name} on WhatsApp`}>
                                     <MessageSquare className="h-4 w-4" />
                                   </a>
                                 </Button>
                                 <div className={`rounded px-2 py-1 ${
                          l.feedback === "Prospect" ? "bg-accent text-accent-foreground" :
                          l.feedback === "Follow-up" ? "bg-warning text-warning-foreground" :
                          l.feedback === "Visited" ? "bg-success text-success-foreground" :
                          l.feedback === "Rejected" ? "bg-destructive text-destructive-foreground" :
                          ""}`
                          }>
                                   <a {...getWhatsAppLinkProps(l.phone)}
                                     className="text-left font-medium hover:underline"
                                     title="Open WhatsApp chat">{l.name}</a>
                                 </div>
                               </div>
                               {!l.leadDate && (
                                 <Badge variant="warning" className="mt-1">No Lead Date</Badge>
                               )}
                               <div className={`text-sm rounded px-2 py-1 mt-1 ${
                          l.feedback === "Prospect" ? "bg-accent text-accent-foreground" :
                          l.feedback === "Follow-up" ? "bg-warning text-warning-foreground" :
                          l.feedback === "Visited" ? "bg-success text-success-foreground" :
                          l.feedback === "Rejected" ? "bg-destructive text-destructive-foreground" :
                          "text-muted-foreground"}`
                          }>{l.phone}</div>
                              <div className="flex items-center gap-1 mt-1">
                                <button
                              onClick={() => window.open(`tel:${l.phone}`, '_self')}
                              className="p-1 hover:bg-primary/10 rounded transition-colors"
                              title="Call">

                                  <Phone className="h-4 w-4 text-primary" />
                                </button>
                                <Button asChild variant="ghost" size="icon"
                              className="h-6 w-6 text-success hover:bg-success/10">
                                  <a {...getWhatsAppLinkProps(l.phone)}
                                title="WhatsApp" aria-label={`Open WhatsApp chat with ${l.name}`}>
                                    <MessageCircle className="h-4 w-4" />
                                  </a>
                                </Button>
                                  <button
                              onClick={() => setExpandedRows((prev) => ({ ...prev, [l.id]: !prev[l.id] }))}
                              className="p-1 hover:bg-muted rounded transition-colors ml-1 flex items-center gap-1"
                              title="Show details">

                                    <ChevronDown className={`h-4 w-4 transition-transform ${expandedRows[l.id] ? 'rotate-180' : ''}`} />
                                    {ratingToCategory(l.rating) &&
                              <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full border ${categoryBadgeClasses(ratingToCategory(l.rating))}`}>
                                        {ratingToCategory(l.rating)}
                                      </span>
                              }
                                  </button>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="min-w-[200px] md:min-w-[300px]">
                          <div className="flex items-start gap-2">
                            <div className="max-h-24 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap break-words flex-1 space-y-1">
                              {(() => {
                            const parsedNotes = parseTimestampedNotes(l.notes);
                            if (parsedNotes.length === 0) return <span className="text-muted-foreground">No notes</span>;

                            return parsedNotes.map((note, index) =>
                            <div key={index} className="border-l-2 border-primary/20 pl-2 py-1">
                                    {note.timestamp &&
                              <div className="text-xs text-primary font-medium mb-1">
                                        {note.timestamp}
                                      </div>
                              }
                                    <div className="text-sm text-foreground">
                                      {note.content}
                                    </div>
                                  </div>
                            );
                          })()}
                            </div>
                            <NotesCalendarDialog
                          leadId={l.id}
                          leadName={l.name}
                          currentNotes=""
                          onSave={(notes) => handleNotesUpdate(l.id, notes)} />

                          </div>
                        </TableCell>
                       <TableCell className="hidden lg:table-cell">
                         <LeadCategorySelect
                        rating={l.rating || 0}
                        onCategoryChange={(rating) => handleRatingChange(l.id, rating)}
                        size="sm" />

                       </TableCell>
                       <TableCell className="hidden lg:table-cell">{getFeedbackBadge(l.feedback)}</TableCell>
                       <TableCell className="text-right space-x-2">
                         <Button variant="outline" size="sm" onClick={() => {setEditing(l);setOpen(true);}}>Edit</Button>
                         <DoubleConfirmDelete onDelete={() => deleteLead(l.id)} />
                       </TableCell>
                     </TableRow>
                     {expandedRows[l.id] &&
                  <TableRow key={`${l.id}-expanded`} className="bg-muted/20">
                         <TableCell></TableCell>
                         <TableCell colSpan={5}>
                           <div className="py-2 space-y-2 text-sm">
                             <div className="flex items-center gap-2">
                               <span className="font-medium">Source:</span>
                               <span>{l.source}{l.sourceDetails ? ` • ${l.sourceDetails}` : ''}</span>
                             </div>
                             {l.leadDate &&
                        <div className="flex items-center gap-2">
                                 <CalendarIcon className="h-4 w-4" />
                                 <span className="font-medium">Lead Date:</span>
                                 <span>{format(new Date(l.leadDate), "PPP")}</span>
                               </div>
                        }
                           </div>
                         </TableCell>
                       </TableRow>
                  }
                   </React.Fragment>
                )}
                 {filtered.length === 0 &&
                <TableRow>
                     <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No contacts found</TableCell>
                   </TableRow>
                }
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <BulkWhatsApp selectedIds={selectedIds} clearSelection={() => setSelection({})} allLeads={filtered} />
    </section>);

}

function BulkWhatsApp({ selectedIds, clearSelection, allLeads }: {selectedIds: string[];clearSelection: () => void;allLeads?: Lead[];}) {
  const { sendWhatsAppNow, scheduleWhatsApp, whatsappHistory } = useCRM();
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [when, setWhen] = useState<string>("");
  const [selectedCategories, setSelectedCategories] = useState<WhatsAppBroadcastCategory[]>([]);
  const [pickedIds, setPickedIds] = useState<Set<string>>(() => new Set(selectedIds));
  const [progress, setProgress] = useState<{ id: string; name: string; status: WhatsAppProgressStatus }[]>([]);
  const groupId = React.useId();

  const categoryLeads = useMemo(
    () => filterLeadsByWhatsAppCategories(allLeads ?? [], selectedCategories),
    [allLeads, selectedCategories],
  );
  const categoryCounts = useMemo(() => {
    const counts = Object.fromEntries(WHATSAPP_BROADCAST_CATEGORIES.map((c) => [c, 0])) as Record<WhatsAppBroadcastCategory, number>;
    (allLeads ?? []).forEach((lead) => getWhatsAppBroadcastCategories(lead).forEach((c) => { counts[c] += 1; }));
    return counts;
  }, [allLeads]);

  // Only contacts that are still visible under the checked categories count as selected.
  const targetLeads = useMemo(() => categoryLeads.filter((l) => pickedIds.has(l.id)), [categoryLeads, pickedIds]);
  const previewLead = targetLeads[0];
  const previewMessage = previewLead ? personalizeWhatsAppMessage(message, previewLead.name) : "";
  const allCategoriesChecked = selectedCategories.length === WHATSAPP_BROADCAST_CATEGORIES.length;
  const allLeadsPicked = categoryLeads.length > 0 && targetLeads.length === categoryLeads.length;
  const sending = progress.some((p) => p.status === "waiting" || p.status === "sending");

  const toggleCategory = (category: WhatsAppBroadcastCategory, checked: boolean) => {
    setSelectedCategories((current) => checked ? [...current, category] : current.filter((item) => item !== category));
  };
  const toggleLead = (id: string, checked: boolean) => {
    setPickedIds((cur) => { const next = new Set(cur); checked ? next.add(id) : next.delete(id); return next; });
  };
  const toggleAllLeads = (checked: boolean) => {
    setPickedIds((cur) => {
      const next = new Set(cur);
      categoryLeads.forEach((l) => checked ? next.add(l.id) : next.delete(l.id));
      return next;
    });
  };

  const reset = () => {
    setMessage("");
    setWhen("");
    setSelectedCategories([]);
    setPickedIds(new Set());
  };

  const act = () => {
    const targetIds = targetLeads.map((l) => l.id);
    if (!targetIds.length) {
      toast({ title: "Select contacts first", variant: "destructive" });
      return;
    }
    if (!message.trim()) {
      toast({ title: "Enter a message", variant: "destructive" });
      return;
    }
    if (mode === "now") {
      setProgress(targetLeads.map((l) => ({ id: l.id, name: l.name, status: "waiting" as WhatsAppProgressStatus })));
      sendWhatsAppNow(targetIds, message.trim(), (leadId, status) => {
        setProgress((cur) => cur.map((p) => p.id === leadId ? { ...p, status } : p));
      });
      clearSelection();
    } else {
      if (!when) {
        toast({ title: "Pick date & time", variant: "destructive" });
        return;
      }
      scheduleWhatsApp({ datetime: new Date(when).toISOString(), message: message.trim(), leadIds: targetIds });
      clearSelection();
      setMessage("");
      setWhen("");
    }
  };

  const statusLabel: Record<WhatsAppProgressStatus, string> = { waiting: "Waiting…", sending: "Sending…", sent: "Sent", failed: "Failed" };
  const statusClass: Record<WhatsAppProgressStatus, string> = {
    waiting: "text-muted-foreground", sending: "text-primary", sent: "text-green-600", failed: "text-destructive",
  };
  const doneCount = progress.filter((p) => p.status === "sent" || p.status === "failed").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" /> WhatsApp Bulk Sender</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Contact categories</legend>
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${groupId}-all-cats`}
              checked={allCategoriesChecked ? true : selectedCategories.length ? "indeterminate" : false}
              onCheckedChange={(c) => setSelectedCategories(c === true ? [...WHATSAPP_BROADCAST_CATEGORIES] : [])}
            />
            <Label htmlFor={`${groupId}-all-cats`} className="cursor-pointer font-medium">Select All Categories</Label>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {WHATSAPP_BROADCAST_CATEGORIES.map((category) => {
              const checkboxId = `${groupId}-${category}`;
              return (
                <div key={category} className="flex items-center gap-2">
                  <Checkbox
                    id={checkboxId}
                    checked={selectedCategories.includes(category)}
                    onCheckedChange={(checked) => toggleCategory(category, checked === true)}
                  />
                  <Label htmlFor={checkboxId} className="cursor-pointer font-normal">
                    {category} ({categoryCounts[category]})
                  </Label>
                </div>
              );
            })}
          </div>
        </fieldset>

        {selectedCategories.length > 0 &&
          <div className="rounded-md border">
            <div className="flex items-center justify-between gap-2 border-b p-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`${groupId}-all-leads`}
                  checked={allLeadsPicked ? true : targetLeads.length ? "indeterminate" : false}
                  onCheckedChange={(c) => toggleAllLeads(c === true)}
                  disabled={categoryLeads.length === 0}
                />
                <Label htmlFor={`${groupId}-all-leads`} className="cursor-pointer font-medium">
                  Select all filtered leads ({categoryLeads.length})
                </Label>
              </div>
              <span className="text-xs text-muted-foreground">{targetLeads.length} selected</span>
            </div>
            <div className="max-h-64 overflow-auto divide-y">
              {categoryLeads.length === 0 &&
                <p className="p-3 text-sm text-muted-foreground">No leads in the checked categories.</p>
              }
              {categoryLeads.map((lead) => {
                const id = `${groupId}-lead-${lead.id}`;
                return (
                  <div key={lead.id} className="flex items-center gap-3 p-2">
                    <Checkbox id={id} checked={pickedIds.has(lead.id)} onCheckedChange={(c) => toggleLead(lead.id, c === true)} />
                    <Label htmlFor={id} className="flex flex-1 cursor-pointer flex-wrap items-center justify-between gap-2 font-normal">
                      <span className="font-medium">{lead.name || "Unnamed"}</span>
                      <span className="text-xs text-muted-foreground">
                        {lead.phone} • {getWhatsAppBroadcastCategories(lead).join(", ")}
                      </span>
                    </Label>
                  </div>
                );
              })}
            </div>
          </div>
        }

        <div className="grid gap-2">
          <Label htmlFor={`${groupId}-message`}>Message</Label>
          <Textarea
            id={`${groupId}-message`}
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hello {name}, we have an update for you..."
          />
          <p className="text-xs text-muted-foreground">Use {"{name}"} or [name] to insert each contact's actual name. Contacts are sent one by one with a random 2–5 second gap.</p>
          {message && previewLead &&
            <div className="rounded-md border bg-muted/40 p-3 text-sm" aria-live="polite">
              <span className="font-medium">Preview for {previewLead.name}:</span>
              <p className="mt-1 whitespace-pre-wrap break-words">{previewMessage}</p>
            </div>
          }
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid gap-2">
              <Label>Mode</Label>
              <Select value={mode} onValueChange={(v: "now" | "schedule") => setMode(v)}>
                <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="now">Send now</SelectItem>
                  <SelectItem value="schedule">Schedule</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {mode === "schedule" &&
            <div className="grid gap-2">
                <Label>Send at</Label>
                <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </div>
            }
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={reset} disabled={sending}>Reset</Button>
            <Button variant="hero" onClick={act} disabled={sending}>
              {mode === "now" ? "Send to Selected" : "Schedule Selected"} ({targetLeads.length})
            </Button>
          </div>
        </div>

        <div className="pt-2">
          <h4 className="text-sm font-medium mb-2">Sending history</h4>
          {progress.length > 0 &&
            <div className="mb-3 rounded-md border p-2" aria-live="polite">
              <p className="mb-2 text-sm font-medium">
                {sending ? "Sending" : "Last broadcast"}: {doneCount} of {progress.length} done
              </p>
              <div className="space-y-1 max-h-48 overflow-auto">
                {progress.map((p) =>
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span>{p.name || "Unnamed"}</span>
                    <span className={statusClass[p.status]}>{statusLabel[p.status]}</span>
                  </div>
                )}
              </div>
            </div>
          }
          <div className="space-y-2 max-h-48 overflow-auto">
            {whatsappHistory.length === 0 &&
            <p className="text-sm text-muted-foreground">No WhatsApp history yet.</p>
            }
            {whatsappHistory.map((h) =>
            <div key={h.id} className="text-sm flex items-center justify-between p-2 rounded-md border">
                <span className="text-muted-foreground">{new Date(h.date).toLocaleString()}</span>
                <span>{h.status === "sent" ? "Sent" : "Scheduled"} • {h.count} contact(s)</span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>);

}

function LogoutButton() {
  const { signOut } = useAuth();
  return (
    <Button variant="outline" onClick={signOut} className="text-foreground border-border hover:bg-accent hover:text-accent-foreground font-medium">
      <LogOut className="h-4 w-4 mr-1" /> Logout
    </Button>);

}

function Page() {
  useSEO();
  const { leads } = useCRM();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>("contacts");
  const [selectedFilters, setSelectedFilters] = useState<(Feedback | "ALL")[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | undefined>(undefined);
  const [brandName, setBrandName] = useState<string>("");

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("brand_name")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data?.brand_name) setBrandName(data.brand_name);
      });
  }, [user]);

  const handleContactClick = (leadId: string) => {
    setSelectedLeadId(leadId);
    setTab("contacts");
  };

  const handleToggleFilter = (filter: Feedback | "ALL") => {
    if (filter === "ALL") {
      // If ALL is clicked, clear all other filters
      setSelectedFilters((prev) => prev.includes("ALL") ? [] : ["ALL"]);
    } else {
      setSelectedFilters((prev) => {
        // Remove "ALL" if it was selected
        const withoutAll = prev.filter((f) => f !== "ALL");

        // Toggle the clicked filter
        if (withoutAll.includes(filter)) {
          return withoutAll.filter((f) => f !== filter);
        } else {
          return [...withoutAll, filter];
        }
      });
    }
    setTab("contacts");
  };
  return (
    <div className="min-h-screen">
      <header className="relative mb-4 overflow-hidden rounded-xl border bg-[linear-gradient(120deg,_hsl(var(--primary))_0%,_hsl(var(--accent))_100%)] text-primary-foreground">
        <div className="px-6 py-4 md:px-10">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-xl md:text-2xl font-semibold">{brandName || "CRM"}</h1>
            <div className="flex items-center gap-2">
              <DataUpload />
              <LogoutButton />
            </div>
          </div>
        </div>
      </header>

      <main className="space-y-6">
        <Metrics onToggleFilter={handleToggleFilter} selectedFilters={selectedFilters} />

        <Tabs value={tab} onValueChange={setTab} className="mt-2">
          <TabsList>
            <TabsTrigger value="contacts">Contacts</TabsTrigger>
            <TabsTrigger value="reminders">Reminders</TabsTrigger>
            <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
            <TabsTrigger value="diary">Diary</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
          </TabsList>

          <TabsContent value="contacts" className="space-y-4">
            <ContactsSection activeFeedbacks={selectedFilters} selectedLeadId={selectedLeadId} />
          </TabsContent>

          <TabsContent value="reminders" className="space-y-4">
            <RemindersSection renderContactDetails={(reminder) => <ReminderContactProfile leadId={reminder.leadId} reminder={reminder} />} />
          </TabsContent>

          <TabsContent value="whatsapp" className="space-y-4">
            <BulkWhatsApp selectedIds={[]} clearSelection={() => {}} allLeads={leads} />
          </TabsContent>

          <TabsContent value="diary" className="space-y-4">
            <Diary />
          </TabsContent>

          <TabsContent value="notes" className="space-y-4">
            <Notes />
          </TabsContent>
        </Tabs>
      </main>
    </div>);

}

const Index = () => {
  return (
    <CRMProvider>
      <Page />
    </CRMProvider>);

};

export default Index;