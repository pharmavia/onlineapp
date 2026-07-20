
export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  taxCode?: string;
  role: UserRole;
  status?: 'active' | 'suspended';
  registrationStatus?: 'provisioned' | 'active' | 'invited';
  subscriptionStatus?: 'active' | 'inactive' | 'cancelling';
  subscriptionEndsAt?: string;
  stripeSubscriptionId?: string;
  patientCode?: string;
  streak?: number;
  lastTakenDate?: string;
  pharmacyId?: string;
  avatarUrl?: string;
  showIntro?: boolean;
  loyaltyCardNumber?: string;
  deliveryAddress?: string;
  notifyHubPosts?: boolean;
}

export enum UserRole {
  BASE_PATIENT = 'BASE_PATIENT',
  HUB_PATIENT = 'HUB_PATIENT',
  CAREGIVER = 'CAREGIVER',
  PHARMACY_ADMIN = 'PHARMACY_ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN'
}

export enum DoseStatus {
  SCHEDULED = 'SCHEDULED',
  TAKEN = 'TAKEN',
  SNOOZED = 'SNOOZED',
  MISSED = 'MISSED'
}

export enum VitalType {
  PRESSURE = 'PRESSURE',
  GLUCOSE = 'GLUCOSE',
  WEIGHT = 'WEIGHT',
  TEMP = 'TEMP'
}

export interface Medication {
  id: string;
  patientId: string; 
  name: string;
  dosage: string;
  instructions: string;
  frequency: 'daily' | 'weekly' | 'custom';
  days?: string[]; 
  times: string[]; 
  remainingDoses: number;
  totalDoses: number;
  lowStockThreshold: number;
  addedBy: string;
  isArchived?: boolean;
  preferredPharmacyId?: string;
  reminderMinutesBefore?: number;
}

export interface Dose {
  id: string;
  patientId: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  time: string;
  date: string;
  status: DoseStatus;
  snoozeCount?: number;
  lastSnoozeTime?: number;
  takenBy?: string; // ID of the user who marked it as taken
  takenAt?: number; // Timestamp when it was taken
}

export interface VitalRecord {
  id: string;
  patientId: string;
  type: VitalType;
  value: number;
  unit: string;
  timestamp: number;
}

export interface Connection {
  caregiverId: string;
  patientId: string;
  caregiverName: string;
  patientName: string;
  relationship: string;
  /** Minutes after the scheduled dose time before this caregiver is notified of a missed dose (default 10) */
  missedDoseDelayMinutes: number;
  permissions: {
    view: boolean;
    confirm: boolean;
    edit: boolean;
    canAdd: boolean;
    manageRefills: boolean;
    notify?: boolean;
  };
}

export interface PatientLicense {
  id: string;
  pharmacyId: string;
  patientEmail: string;
}

export interface PharmacyProfile {
  id: string;
  name: string;
  address: string;
  phone: string;
  website?: string;
  openingHours?: string;
  lat: number;
  lng: number;
  totalLicenses: number;
  usedLicenses: number;
  adminId: string;
  isArchived?: boolean;
  status?: 'active' | 'suspended';
  webhookUrl?: string;
  supportsDelivery?: boolean;
  deliveryRadius?: number;
}

export interface AppSettings {
  isSimpleMode: boolean;
  largeText: boolean;
  triviaEnabled: boolean;
  triggerEnabled: boolean;
  settingsNotifEnabled: boolean;
  isDarkMode: boolean;
  isListView: boolean;
  language: 'IT' | 'EN';
  ttsEnabled: boolean;
  showIntro: boolean;
}

export interface PharmacyOffer {
  id: string;
  pharmacyId: string;
  title: string;
  description: string;
  imageUrl?: string;
  externalLink?: string;
  timestamp: number;
  isPrivate: boolean; // True if only for licensed hub patients
  imageFit?: 'cover' | 'contain'; // How the image is displayed: crop (cover) or show full (contain)
  imageCropY?: number; // 0-100, vertical crop position when imageFit = 'cover' (default 50 = center)
}

export interface RefillRequest {
  id: string;
  patientId: string;
  patientName: string;
  pharmacyId: string;
  medicationId: string;
  medicationName: string;
  dosage?: string;
  status: 'PENDING' | 'READY' | 'PICKED_UP' | 'CANCELLED' | 'DELIVERED';
  fulfillmentType: 'PICKUP' | 'DELIVERY';
  deliveryAddress?: string;
  deliveryNotes?: string;
  timestamp: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'refill' | 'hub' | 'system';
  read: boolean;
  timestamp: number;
}
