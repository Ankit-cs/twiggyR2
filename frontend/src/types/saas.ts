import type { BriefAnalysis } from "./briefready";

export type UserRole = "freelancer" | "agency_admin" | "client";

export interface UserSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  token?: string;
  loggedInAt: string;
}

export type ClientStatus = "lead" | "active" | "retainer" | "archived";

export interface ClientRecord {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ClientStatus;
  tags: string[];
  notes: string;
  createdAt: string;
}

export type ProjectStage =
  | "scoping"
  | "clarifications_sent"
  | "scope_frozen"
  | "active"
  | "completed";

export type MilestoneStatus = "pending" | "in_progress" | "submitted" | "approved";

export interface MilestoneItem {
  id: string;
  title: string;
  dueDate: string;
  amount: number;
  status: MilestoneStatus;
  clientApproved: boolean;
}

export interface ChangeOrder {
  id: string;
  title: string;
  rawMessage: string;
  addedScope: string;
  vagueFlagsCount: number;
  amountDelta: number;
  daysDelta: number;
  status: "pending" | "approved" | "declined";
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  description: string;
  hours: number;
  hourlyRate: number;
  date: string;
  billable: boolean;
}

export interface ActivityItem {
  id: string;
  actor: string;
  message: string;
  kind: "system" | "note" | "client" | "scope";
  createdAt: string;
}

export interface ProjectMessage {
  id: string;
  projectId: string;
  senderName: string;
  senderRole: "freelancer" | "client";
  body: string;
  createdAt: string;
}

export interface ClarificationAnswer {
  questionId: string;
  question: string;
  answer: string;
  answeredAt: string;
}

export interface SOWSignature {
  freelancerSignedBy?: string;
  freelancerSignedAt?: string;
  clientSignedBy?: string;
  clientSignedAt?: string;
}

export interface BriefVersionSnapshot {
  id: string;
  label: string;
  savedAt: string;
  readinessScore: number;
  analysis: BriefAnalysis;
}

export interface ProjectRecord {
  id: string;
  clientId: string;
  title: string;
  stage: ProjectStage;
  budget: number;
  currency: string;
  deadline: string;
  portalToken: string;
  brief: BriefAnalysis | null;
  briefVersions: BriefVersionSnapshot[];
  milestones: MilestoneItem[];
  changeOrders: ChangeOrder[];
  timeEntries: TimeEntry[];
  activity: ActivityItem[];
  messages?: ProjectMessage[];
  clarifications: ClarificationAnswer[];
  signature: SOWSignature;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export interface InvoiceLineItem {
  id: string;
  description: string;
  amount: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNo: string;
  clientId: string;
  projectId: string;
  title: string;
  lineItems: InvoiceLineItem[];
  amount: number;
  currency: string;
  status: InvoiceStatus;
  isRetainer?: boolean;
  dueDate: string;
  paidAt?: string;
  createdAt: string;
}

export type TeamRole = "owner" | "admin" | "editor" | "viewer";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  projectScope: "all" | "selected";
  status: "active" | "invited";
  joinedAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  read: boolean;
  link?: string;
  createdAt: string;
}

export interface WorkspaceSettings {
  workspaceName: string;
  ownerName: string;
  ownerEmail: string;
  defaultCurrency: "USD" | "INR" | "EUR" | "GBP";
  defaultHourlyRate: number;
  portalTagline: string;
  emailAlerts: boolean;
}

export interface SaaSState {
  session: UserSession | null;
  clients: ClientRecord[];
  projects: ProjectRecord[];
  invoices: InvoiceRecord[];
  team: TeamMember[];
  notifications: NotificationItem[];
  settings: WorkspaceSettings;
}
