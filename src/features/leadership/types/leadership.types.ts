export interface LeadershipPosition {
  id: string;
  tenant_id: string;
  departmentId: string;
  name: string;
  active: boolean;
  studentRequired: boolean;
}

export interface LeadershipPolicy {
  id: string;
  tenant_id: string;
  allowMultipleAssignments: boolean;
  maxActiveAssignments: number;
  allowSameDepartmentMultiple: boolean;
  incompatiblePositionPairs: Array<[string, string]>;
  isActive: boolean;
}

export type LeadershipAssignmentStatus = "active" | "completed" | "transferred" | "removed";

export interface LeadershipAssignment {
  id: string;
  tenant_id: string;
  studentId: string;
  departmentId: string;
  positionId: string;
  startDate: string;
  expectedEndDate?: string;
  endDate?: string;
  status: LeadershipAssignmentStatus;
  appointmentMethod?: "election" | "appointment" | "rotation";
  reason?: string;
  approvedBy?: string;
  notes?: string;
  transferredToId?: string;
}

export interface LeadershipEndInput {
  endDate: string;
  status: Exclude<LeadershipAssignmentStatus, "active">;
  reason: string;
  approvedBy?: string;
  notes?: string;
}
