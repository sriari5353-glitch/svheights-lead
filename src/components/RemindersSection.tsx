
import React, { useMemo, useState } from "react";
import { useCRM } from "@/context/CRMContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarDays, Clock, CheckCircle, AlertCircle, Loader2, MoreVertical, Calendar as CalendarIcon, Check, Trash2, ChevronDown } from "lucide-react";
import { format, isAfter, isBefore, addHours } from "date-fns";
import type { Reminder } from "@/types/crm";
import { formatSchedule, getOriginalSchedule, getReschedules } from "@/utils/reminderActivity";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";

export default function RemindersSection({ renderContactDetails, renderActivityHistory }: {
  /** Renders the saved contact inside a reminder's "Contact details" dropdown. */
  renderContactDetails?: (reminder: Reminder) => React.ReactNode;
  /** Renders the activity history shown directly below "Reminder created". */
  renderActivityHistory?: (reminder: Reminder) => React.ReactNode;
}) {
  const { reminders, leads, addReminder, deleteReminder, updateReminder } = useCRM();
  const [leadId, setLeadId] = useState<string>("");
  const [when, setWhen] = useState<Date | undefined>(undefined);
  const [message, setMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  
  // Reschedule dialog state
  const [rescheduleDialogOpen, setRescheduleDialogOpen] = useState(false);
  const [rescheduleReminder, setRescheduleReminder] = useState<any>(null);
  const [newDateTime, setNewDateTime] = useState<string>("");
  const [newMessage, setNewMessage] = useState<string>("");

  // The reminder whose saved contact is shown below it
  const [expandedReminderId, setExpandedReminderId] = useState<string | null>(null);

  // Bulk delete state for completed reminders
  const [selectedCompleted, setSelectedCompleted] = useState<Record<string, boolean>>({});

  const { upcoming, overdue, completed } = useMemo(() => {
    const now = new Date();
    const sortedReminders = [...reminders].sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
    
    return {
      upcoming: sortedReminders.filter(r => !r.notified && isAfter(new Date(r.datetime), now)),
      overdue: sortedReminders.filter(r => !r.notified && isBefore(new Date(r.datetime), now)),
      completed: sortedReminders.filter(r => r.notified)
    };
  }, [reminders]);

  const createReminder = async () => {
    if (!leadId || !when) {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
      return;
    }

    setIsLoading(true);
    setSaveStatus("saving");

    try {
      const result = await addReminder({ 
        leadId, 
        datetime: new Date(when).toISOString(), 
        message: message.trim() || "Follow-up reminder" 
      });

      if (result.ok) {
        setSaveStatus("saved");
        setLeadId("");
        setWhen(undefined);
        setMessage("");
        setTimeout(() => setSaveStatus("idle"), 3000);
      } else {
        setSaveStatus("error");
        setTimeout(() => setSaveStatus("idle"), 3000);
      }
    } catch (error) {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const markAsCompleted = async (reminder: any) => {
    try {
      await updateReminder({ ...reminder, notified: true });
    } catch (error) {
      console.error("Failed to mark reminder as completed:", error);
    }
  };

  const openRescheduleDialog = (reminder: any) => {
    setRescheduleReminder(reminder);
    setNewDateTime(format(new Date(reminder.datetime), "yyyy-MM-dd'T'HH:mm")); // local time for the datetime-local input
    setNewMessage(reminder.message);
    setRescheduleDialogOpen(true);
  };

  const handleReschedule = async () => {
    if (!rescheduleReminder || !newDateTime) return;

    try {
      await updateReminder({
        ...rescheduleReminder,
        datetime: new Date(newDateTime).toISOString(),
        message: newMessage
      });
      setRescheduleDialogOpen(false);
      setRescheduleReminder(null);
      setNewDateTime("");
      setNewMessage("");
    } catch (error) {
      console.error("Failed to reschedule reminder:", error);
    }
  };

  // Bulk delete functions for completed reminders
  const toggleCompletedSelection = (reminderId: string, checked: boolean) => {
    setSelectedCompleted(prev => ({
      ...prev,
      [reminderId]: checked
    }));
  };

  const toggleAllCompleted = (checked: boolean) => {
    const newSelection: Record<string, boolean> = {};
    completed.forEach(reminder => {
      newSelection[reminder.id] = checked;
    });
    setSelectedCompleted(newSelection);
  };

  const deleteSelectedCompleted = async () => {
    const selectedIds = Object.keys(selectedCompleted).filter(id => selectedCompleted[id]);
    
    try {
      await Promise.all(selectedIds.map(id => deleteReminder(id)));
      setSelectedCompleted({});
    } catch (error) {
      console.error("Failed to delete selected reminders:", error);
    }
  };

  const selectedCompletedCount = Object.values(selectedCompleted).filter(Boolean).length;
  const allCompletedSelected = completed.length > 0 && completed.every(r => selectedCompleted[r.id]);

  const getSaveStatusIcon = () => {
    switch (saveStatus) {
      case "saving":
        return <Loader2 className="h-4 w-4 animate-spin" />;
      case "saved":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "error":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return null;
    }
  };

  const getSaveStatusText = () => {
    switch (saveStatus) {
      case "saving":
        return "Saving...";
      case "saved":
        return "Saved successfully";
      case "error":
        return "Failed to save";
      default:
        return "";
    }
  };

  const getReminderStatus = (reminder: any) => {
    const now = new Date();
    const reminderDate = new Date(reminder.datetime);
    
    if (reminder.notified) {
      return { variant: "secondary" as const, text: "Completed", icon: CheckCircle };
    } else if (isBefore(reminderDate, now)) {
      return { variant: "destructive" as const, text: "Overdue", icon: AlertCircle };
    } else if (isBefore(reminderDate, addHours(now, 24))) {
      return { variant: "default" as const, text: "Due Soon", icon: Clock };
    } else {
      return { variant: "outline" as const, text: "Upcoming", icon: CalendarDays };
    }
  };

  // A plain render function, not a component: a component declared here would be
  // recreated on every render and close any dialog open inside the contact details.
  const renderReminderCard = ({ reminder, showActions = true, showCheckbox = false }: { reminder: any; showActions?: boolean; showCheckbox?: boolean }) => {
    const lead = leads.find((l) => l.id === reminder.leadId);
    const status = getReminderStatus(reminder);
    const StatusIcon = status.icon;
    const reminderDate = new Date(reminder.datetime);
    const isExpanded = expandedReminderId === reminder.id;
    const toggleExpanded = () =>
      setExpandedReminderId((prev) => (prev === reminder.id ? null : reminder.id));
    const highlight = "font-highlight font-bold text-foreground";
    const subtle = "text-xs font-normal text-muted-foreground";
    const reschedules = getReschedules(reminder);
    const createdDate = reminder.createdAt ? new Date(reminder.createdAt) : null;

    return (
      <div className="rounded-md border">
      <div className="flex items-center justify-between p-3">
        <div className="flex items-center gap-3 flex-1">
          {showCheckbox && (
            <Checkbox
              checked={selectedCompleted[reminder.id] || false}
              onCheckedChange={(checked) => toggleCompletedSelection(reminder.id, Boolean(checked))}
            />
          )}
          <div className="text-sm flex-1 cursor-pointer" onClick={toggleExpanded}>
            <div className="font-medium flex items-center gap-2">
              <StatusIcon className="h-4 w-4" />
              <button 
                type="button"
                aria-expanded={isExpanded}
                onClick={(e) => { e.stopPropagation(); toggleExpanded(); }}
                className="hover:underline hover:text-primary cursor-pointer text-left"
              >
                {lead?.name} • {lead?.phone}
              </button>
              <Badge variant={status.variant}>{status.text}</Badge>
              {reschedules.length > 0 && <Badge variant="outline" className="border-foreground font-bold">RESCHEDULED</Badge>}
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold">Reminder created</span>
              <span className={subtle}>
                {createdDate && !isNaN(createdDate.getTime()) ? format(createdDate, "d MMM yyyy, h:mm a") : "Time not recorded"}
              </span>
            </div>
            {renderActivityHistory && (
              <div className="mt-2 mb-2 cursor-auto" onClick={(e) => e.stopPropagation()}>
                {renderActivityHistory(reminder)}
              </div>
            )}
            <div className={`${highlight} mt-1 text-base`}>{format(reminderDate, "d MMMM yyyy")}</div>
            <div className={highlight}>{format(reminderDate, "h:mm a")}</div>
            {reschedules.length > 0 && (
              <div className="mt-1 space-y-0.5">
                <div><span className={subtle}>Original Schedule:</span> {formatSchedule(getOriginalSchedule(reminder))}</div>
                {reschedules.slice(0, -1).map((entry, index) => (
                  <div key={index}><span className={subtle}>Rescheduled to:</span> {formatSchedule(entry.to)}</div>
                ))}
                <div><span className={subtle}>Latest Rescheduled Time:</span> <span className={highlight}>{formatSchedule(reminder.datetime)}</span></div>
                <div><span className={subtle}>Status:</span> <span className={highlight}>RESCHEDULED</span></div>
              </div>
            )}
            {reminder.message && <div className={`${highlight} mt-1 whitespace-pre-wrap break-words`}>{reminder.message}</div>}
          </div>
        </div>
        {showActions && !reminder.notified && (
          <div className="flex items-center gap-2 ml-4">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => markAsCompleted(reminder)}
              className="text-green-600 hover:text-green-700"
            >
              <Check className="h-4 w-4 mr-1" />
              Complete
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => openRescheduleDialog(reminder)}
            >
              <CalendarIcon className="h-4 w-4 mr-1" />
              Reschedule
            </Button>
            <Button variant="outline" size="sm" onClick={() => deleteReminder(reminder.id)}>
              Remove
            </Button>
          </div>
        )}
        {showActions && reminder.notified && !showCheckbox && (
          <Button variant="outline" size="sm" onClick={() => deleteReminder(reminder.id)}>
            Remove
          </Button>
        )}
      </div>
      {renderContactDetails && (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={toggleExpanded}
          className="flex w-full items-center justify-between border-t px-3 py-2 text-sm font-medium hover:bg-muted/50"
        >
          <span>Contact details</span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
        </button>
      )}
      {isExpanded && (
        <div className="border-t bg-background">
          {renderContactDetails?.(reminder)}
        </div>
      )}
      </div>
    );
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> 
            Reminders
            {(upcoming.length > 0 || overdue.length > 0) && (
              <Badge variant="default" className="ml-2">
                {upcoming.length + overdue.length} active
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Add New Reminder Form */}
          <div className="grid gap-4 p-4 border rounded-lg bg-muted/30">
            <h4 className="text-sm font-medium">Add New Reminder</h4>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label>Contact</Label>
                <Select value={leadId} onValueChange={setLeadId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose contact" />
                  </SelectTrigger>
                  <SelectContent>
                    {leads.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name} • {l.phone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Date & time</Label>
                <div className="flex gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="justify-start flex-1">
                        <CalendarDays className="h-4 w-4 mr-2" />
                        {when ? format(when, "PPP") : "Pick a date"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={when}
                        onSelect={(date) => {
                          if (date) {
                            const newDate = new Date(date);
                            if (when) {
                              newDate.setHours(when.getHours(), when.getMinutes(), 0, 0);
                            } else {
                              newDate.setHours(9, 0, 0, 0);
                            }
                            setWhen(newDate);
                          }
                        }}
                        initialFocus
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                  
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="px-3">
                        <Clock className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-4" align="start">
                      <div className="space-y-2">
                        <Label>Select Time (Optional)</Label>
                        <Input 
                          type="time" 
                          value={when ? format(when, "HH:mm") : "09:00"}
                          onChange={(e) => {
                            const [hours, minutes] = e.target.value.split(':').map(Number);
                            const newDate = when ? new Date(when) : new Date();
                            newDate.setHours(hours, minutes, 0, 0);
                            setWhen(newDate);
                          }}
                        />
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Message (optional)</Label>
              <Textarea 
                rows={2} 
                value={message} 
                onChange={(e) => setMessage(e.target.value)} 
                placeholder="Custom reminder message..." 
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {getSaveStatusIcon()}
                {getSaveStatusText() && <span>{getSaveStatusText()}</span>}
              </div>
              <Button 
                variant="default" 
                onClick={createReminder}
                disabled={isLoading || !leadId || !when}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Add reminder"
                )}
              </Button>
            </div>
          </div>

          {/* Overdue Reminders */}
          {overdue.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-500" />
                <h4 className="text-sm font-medium text-red-600">Overdue - Action Required ({overdue.length})</h4>
              </div>
              <div className="space-y-2">
                {overdue.map((r) => (
                  <div key={r.id} className="border border-red-200 bg-red-50 rounded-md">
                    {renderReminderCard({ reminder: r })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upcoming Reminders */}
          {upcoming.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-500" />
                <h4 className="text-sm font-medium">Upcoming ({upcoming.length})</h4>
              </div>
              <div className="space-y-2">
                {upcoming.map((r) => (
                  <React.Fragment key={r.id}>{renderReminderCard({ reminder: r })}</React.Fragment>
                ))}
              </div>
            </div>
          )}

          {/* Recently Completed with Bulk Delete */}
          {completed.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <h4 className="text-sm font-medium text-muted-foreground">Completed Reminders ({completed.length})</h4>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={allCompletedSelected}
                      onCheckedChange={toggleAllCompleted}
                    />
                    <span className="text-sm text-muted-foreground">Select All</span>
                  </div>
                  {selectedCompletedCount > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={deleteSelectedCompleted}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Delete Selected ({selectedCompletedCount})
                    </Button>
                  )}
                </div>
              </div>
              <div className="space-y-2 max-h-96 overflow-auto">
                {completed.map((r) => (
                  <div key={r.id} className="border border-green-200 bg-green-50 rounded-md opacity-75">
                    {renderReminderCard({ reminder: r, showActions: false, showCheckbox: true })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty State */}
          {reminders.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <CalendarDays className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-sm">No reminders set yet.</p>
              <p className="text-xs mt-1">Add your first reminder above to get started.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reschedule Dialog */}
      <Dialog open={rescheduleDialogOpen} onOpenChange={setRescheduleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule Reminder</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              <Label>New Date & Time</Label>
              <Input 
                type="datetime-local" 
                value={newDateTime} 
                onChange={(e) => setNewDateTime(e.target.value)}
                min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
              />
            </div>
            <div className="grid gap-2">
              <Label>Message</Label>
              <Textarea 
                rows={3} 
                value={newMessage} 
                onChange={(e) => setNewMessage(e.target.value)} 
                placeholder="Reminder message..." 
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRescheduleDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleReschedule} disabled={!newDateTime}>
                Reschedule
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
