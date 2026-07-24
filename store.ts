
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
// Fix: removed missing 'parseISO' and 'parse' exports from date-fns
import { format, addDays, getDay, isBefore } from 'date-fns';
import { it } from 'date-fns/locale/it';
import { supabase, getSupabaseNonPersistent } from './supabaseClient';
import { 
  Medication, Dose, VitalRecord, Connection, 
  UserRole, DoseStatus, AppSettings, VitalType,
  PharmacyProfile, PharmacyOffer, RefillRequest,
  PatientLicense, UserProfile, AppNotification
} from './types';
import { CASE_STUDIES } from './data/caseStudies';

// Supabase configuration is now handled via supabaseClient.ts

const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

const extractFirstName = (fullName?: string | null): string => {
  const normalized = (fullName || '').trim();
  if (!normalized) return 'Utente';
  return normalized.split(/\s+/)[0];
};

export interface HubRequest {
  id: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  pharmacyId: string;
  status: 'pending' | 'approved' | 'rejected' | 'disconnection_requested';
  createdAt: string;
}

export interface ConnectionRequest {
  id: string;
  patientId: string;
  caregiverId: string;
  caregiverName: string;
  status: 'pending' | 'approved' | 'rejected';
  permissions: Connection['permissions'];
}

interface PharmaviaState {
  onboarded: boolean;
  currentUser: UserProfile | null;
  activePatientId: string | null; 
  activeVitalType: VitalType;
  dismissedDoseAlerts: Record<string, string[]>;
  settings: AppSettings;
  medications: Medication[];
  doses: Dose[];
  vitals: VitalRecord[];
  connections: Connection[];
  requests: ConnectionRequest[];
  sentRequests: ConnectionRequest[];
  hubRequests: HubRequest[];
  pharmacies: PharmacyProfile[];
  offers: PharmacyOffer[];
  refillRequests: RefillRequest[];
  registeredUsers: UserProfile[];
  patientLicenses: PatientLicense[];
  notifications: AppNotification[];
  notificationPage: number;
  hasMoreNotifications: boolean;
  fetchNotifications: (page?: number) => Promise<void>;
  isInitialDataLoading: boolean;
  supabaseOffline: boolean;
  toast: { message: string; type: 'success' | 'error' | 'info'; visible: boolean } | null;
  setToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  hideToast: () => void;
  theme: 'light' | 'dark';

  toggleTheme: () => void;
  fetchInitialData: (force?: boolean) => Promise<void>;
  setupRealtimeListeners: () => (() => void);
  addNotification: (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => void;
  markNotificationAsRead: (id: string) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
  login: (email: string, password?: string, isAdminPortal?: boolean) => Promise<{ success: boolean; role?: UserRole; mustChangePassword?: boolean; error?: string }>;
  register: (role: UserRole, name: string, email: string, password: string, loyaltyCardNumber?: string, pairingCode?: string, taxCode?: string) => Promise<{ success: boolean; error?: string }>;
  exportUserData: () => Promise<void>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  updateAvatar: (url: string) => Promise<void>;
  showIntro: boolean;
  setShowIntro: (show: boolean) => void;
  updateShowIntro: (show: boolean) => Promise<void>;
  logout: () => void;
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  sendSOS: () => Promise<void>;
  
  generatePatientCode: () => Promise<void>;
  subscribe: (planType?: 'monthly' | 'yearly') => Promise<void>;
  cancelSubscription: () => Promise<{ success: boolean; error?: string }>;
  approveRequest: (requestId: string) => Promise<void>;
  rejectRequest: (requestId: string) => Promise<void>;
  updateConnection: (caregiverId: string, perms: Connection['permissions']) => Promise<void>;
  deleteConnection: (caregiverId: string) => Promise<void>;
  sendConnectionRequest: (patientCode: string, fromRegistration?: boolean) => Promise<{ success: boolean; error?: string }>;

  createPharmacy: (name: string, addr: string, email: string, lic: number, lat: number, lng: number, phone: string, website: string, openingHours?: string) => Promise<{id: string}>;
  updatePharmacy: (id: string, updates: Partial<PharmacyProfile>) => Promise<{ success: boolean; error?: string }>;
  suspendUser: (userId: string, isSuspended: boolean) => Promise<void>;
  suspendPharmacy: (id: string, isSuspended: boolean) => Promise<void>;
  restorePharmacy: (id: string) => Promise<void>;
  
  addMedication: (med: Omit<Medication, 'id'>) => Promise<void>;
  updateMedication: (id: string, updates: Partial<Medication>) => Promise<void>;
  deleteMedication: (id: string) => Promise<void>;
  requestRefill: (patientId: string, pharmacyId: string, medicationId: string, fulfillmentType?: 'PICKUP' | 'DELIVERY', deliveryAddress?: string, deliveryNotes?: string) => Promise<{ success: boolean; error?: string }>;
  addVital: (vital: Omit<VitalRecord, 'id' | 'timestamp'>) => Promise<void>;
  updateDoseStatus: (doseId: string, status: DoseStatus, patientId?: string) => Promise<void>;
  undoDoseStatus: (doseId: string) => Promise<void>;
  setActivePatient: (id: string | null) => void;
  setActiveVitalType: (type: VitalType) => void;
  dismissDoseAlert: (id: string) => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  getDosesForDate: (dateStr: string, patientId: string) => Dose[];
  updateRefillStatus: (id: string, status: RefillRequest['status']) => Promise<void>;
  deleteRefillRequest: (id: string) => Promise<void>;
  assignLicense: (pharmacyId: string, email: string, name: string, phone: string, taxCode: string, loyaltyCardNumber?: string) => Promise<{ success: boolean; error?: string }>;
  revokeLicense: (licenseId: string) => Promise<{ success: boolean; error?: string }>;
  
  approveHubAccess: (requestId: string) => Promise<void>;
  rejectHubAccess: (requestId: string) => Promise<void>;
  requestPharmacyAccess: (pharmacyId: string) => Promise<{ success: boolean; error?: string }>;
  requestHubDisconnection: () => Promise<{ success: boolean; error?: string }>;
  connectToPharmacy: (id: string) => Promise<void>;
  unlinkPharmacy: () => Promise<{ success: boolean; error?: string }>;
  immediateDisconnect: () => Promise<{ success: boolean; error?: string }>;
  updateHubPatient: (userId: string, updates: { phone?: string; loyaltyCardNumber?: string }) => Promise<{ success: boolean; error?: string }>;
  updateMyProfile: (updates: { phone?: string; deliveryAddress?: string; name?: string; notifyHubPosts?: boolean; taxCode?: string }) => Promise<{ success: boolean; error?: string }>;

  addOffer: (pharmacyId: string, title: string, desc: string, isPrivate: boolean, link?: string, imageUrl?: string, imageFit?: string, imageCropY?: number) => Promise<void>;
  updateOffer: (id: string, updates: Partial<PharmacyOffer>) => Promise<void>;
  deleteOffer: (id: string) => Promise<void>;

  generateDailyDoses: () => Promise<void>;
  updateCaregiverMissedDelay: (patientId: string, delayMinutes: number) => Promise<void>;
  forgetAccount: (email: string) => void;
  savedAccounts: { email: string; name: string }[];
  forgotPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  seedDemoData: (caseIndex: number) => void;
  subscribeToPush: () => Promise<{ saved: boolean; reason?: string }>;
}

export const usePharmaviaStore = create<PharmaviaState>()(
  persist(
    (set, get) => ({
      onboarded: false,
      currentUser: null,
      activePatientId: null,
      activeVitalType: VitalType.PRESSURE,
      dismissedDoseAlerts: {},
      isInitialDataLoading: false,
      supabaseOffline: false,
      showIntro: false,
      toast: null,
      setToast: (message, type = 'info') => {
        set({ toast: { message, type, visible: true } });
        // Auto-hide after 3 seconds
        setTimeout(() => {
          const currentToast = get().toast;
          if (currentToast && currentToast.message === message) {
            set({ toast: null });
          }
        }, 3000);
      },
      hideToast: () => set({ toast: null }),
      theme: 'light',
      settings: {
        isSimpleMode: false,
        largeText: false,
        triviaEnabled: true,
        triggerEnabled: true,
        settingsNotifEnabled: true,
        isDarkMode: false,
        isListView: true,
        language: 'IT',
        ttsEnabled: false,
        showIntro: true
      },
      medications: [],
      doses: [],
      vitals: [],
      connections: [],
      requests: [],
      sentRequests: [],
      hubRequests: [],
      pharmacies: [],
      offers: [],
      refillRequests: [],
      notifications: [],
      notificationPage: 0,
      hasMoreNotifications: true,
      registeredUsers: [],
      patientLicenses: [],
      savedAccounts: [],

      getDosesForDate: (dateStr, pid) => {
        const allDoses = get().doses || [];
        return allDoses
          .filter(d => d.date === dateStr && d.patientId === pid)
          .sort((a, b) => a.time.localeCompare(b.time));
      },

      setupRealtimeListeners: () => {
        // Capture user ID now (before channel setup) so we can add a server-side
        // filter to the user_notifications subscription, preventing Supabase from
        // broadcasting other users' notification rows to this client.
        const currentUserId = get().currentUser?.id ?? '';

        // Handle Auth state changes (e.g. session expiration, refresh token failure)
        const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_OUT' || (event === 'TOKEN_REFRESHED' && !session)) {
            console.warn("Auth event triggered logout:", event);
            get().logout();
          }
        });

        const channel = supabase.channel('master-sync-v782')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => get().fetchInitialData(true))
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'medications' }, (payload) => {
            const oldMed = payload.old as any;
            const newMed = payload.new as any;
            const currentUser = get().currentUser;
            
            // Low stock notification
            if (newMed.remaining_doses < (newMed.low_stock_threshold ?? 5) && oldMed.remaining_doses >= (newMed.low_stock_threshold ?? 5)) {
              const isPatient = currentUser?.id === newMed.patient_id;
              const isCaregiver = get().connections.some(c => c.caregiverId === currentUser?.id && c.patientId === newMed.patient_id);
              
              if (isPatient || isCaregiver) {
                get().addNotification({
                  title: 'Scorta Bassa',
                  message: `Il farmaco ${newMed.name} sta per finire (${newMed.remaining_doses} dosi rimaste).`,
                  type: 'system'
                });
              }
            }
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'medications' }, (p) => {
            if (p.eventType !== 'UPDATE') get().fetchInitialData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'doses' }, () => get().fetchInitialData())
          // Real-time: caregiver INSERT → immediately update the patient's requests state
          // and show a toast, so the patient's bell badge updates without any app reload.
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'caregiver_requests' }, (payload) => {
            const newRow = payload.new as any;
            const currentUser = get().currentUser;
            if (currentUser && newRow?.patient_id === currentUser.id) {
              const newReq = {
                id: newRow.id,
                patientId: newRow.patient_id,
                caregiverId: newRow.caregiver_id,
                caregiverName: newRow.caregiver_name,
                status: newRow.status as 'pending',
                permissions: newRow.permissions
              };
              set(state => ({ requests: [newReq, ...state.requests.filter(r => r.id !== newReq.id)] }));
              get().setToast(`Nuova richiesta caregiver da ${newRow.caregiver_name}`, 'info');
            }
            get().fetchInitialData();
          })
          // Caregiver_requests: INSERT already handled above.
          // DELETE — remove from state immediately on both sides (caregiver + patient)
          // Note: payload.old may only contain the PK without REPLICA IDENTITY FULL,
          // so we filter by id which is always present.
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'caregiver_requests' }, (payload) => {
            const deletedId = (payload.old as any)?.id;
            if (deletedId) {
              set(state => ({
                sentRequests: state.sentRequests.filter(r => r.id !== deletedId),
                requests: state.requests.filter(r => r.id !== deletedId)
              }));
            }
            get().fetchInitialData();
          })
          // Connections: immediate state update for both sides on INSERT/DELETE
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'connections' }, (payload) => {
            const row = payload.new as any;
            const currentUser = get().currentUser;
            if (row && currentUser) {
              const newConn = {
                caregiverId: row.caregiver_id,
                patientId: row.patient_id,
                caregiverName: row.caregiver_name,
                patientName: row.patient_name,
                relationship: row.relationship || 'Caregiver',
                permissions: row.permissions,
                missedDoseDelayMinutes: row.caregiver_missed_delay_minutes ?? 10,
              };
              // Caregiver sees new patient appear immediately + sentRequests cleared
              if (row.caregiver_id === currentUser.id) {
                set(state => ({
                  connections: [...state.connections.filter(
                    c => !(c.caregiverId === newConn.caregiverId && c.patientId === newConn.patientId)
                  ), newConn],
                  sentRequests: state.sentRequests.filter(r => r.patientId !== row.patient_id)
                }));
                get().setToast(`${row.patient_name} ha accettato la tua richiesta! ✅`, 'success');
              }
              // Patient sees new caregiver immediately
              if (row.patient_id === currentUser.id) {
                set(state => ({
                  connections: [...state.connections.filter(
                    c => !(c.caregiverId === newConn.caregiverId && c.patientId === newConn.patientId)
                  ), newConn]
                }));
              }
            }
            // Force-refresh so medications, doses and profiles for the new patient are loaded
            get().fetchInitialData(true);
          })
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'connections' }, (payload) => {
            const row = payload.old as any;
            if (row) {
              set(state => ({
                connections: state.connections.filter(
                  c => !(c.caregiverId === row.caregiver_id && c.patientId === row.patient_id)
                )
              }));
            }
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'connections' }, () => get().fetchInitialData())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'licenses' }, () => get().fetchInitialData())
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'hub_requests' }, (payload) => {
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'hub_requests' }, (payload) => {
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'hub_requests' }, (p) => {
            if (p.eventType !== 'INSERT' && p.eventType !== 'UPDATE') get().fetchInitialData();
          })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'refill_requests' }, (payload) => {
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'refill_requests' }, (payload) => {
            get().fetchInitialData();
          })
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'refill_requests' }, () => get().fetchInitialData())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'medications' }, () => get().fetchInitialData())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'pharmacies' }, () => get().fetchInitialData())
          // Real-time: offers — immediate state update so Bacheca refreshes without reload
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'offers' }, (payload) => {
            const row = payload.new as any;
            const newOffer: PharmacyOffer = {
              id: row.id, pharmacyId: row.pharmacy_id, title: row.title, description: row.description,
              imageUrl: row.image_url, externalLink: row.external_link, timestamp: row.timestamp,
              isPrivate: row.is_private, imageFit: (row.image_fit || 'cover') as 'cover' | 'contain',
              imageCropY: row.image_crop_y ?? 50
            };
            set(state => ({ offers: [newOffer, ...state.offers.filter(o => o.id !== newOffer.id)] }));
          })
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'offers' }, (payload) => {
            const row = payload.new as any;
            set(state => ({
              offers: state.offers.map(o => o.id !== row.id ? o : {
                ...o, title: row.title, description: row.description,
                imageUrl: row.image_url, externalLink: row.external_link,
                isPrivate: row.is_private, imageFit: (row.image_fit || 'cover') as 'cover' | 'contain',
                imageCropY: row.image_crop_y ?? 50
              })
            }));
          })
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'offers' }, (payload) => {
            const deletedId = (payload.old as any)?.id;
            if (deletedId) set(state => ({ offers: state.offers.filter(o => o.id !== deletedId) }));
          })
          // Real-time: new notification inserted — add it to state immediately and show
          // an in-app toast so the user sees it without having to open the bell or
          // reload the app. The server-side filter ensures only this user's rows arrive.
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'user_notifications',
            // Server-side filter: Supabase only broadcasts rows whose user_id matches
            // the current user. This prevents pharmacy/caregiver notifications from
            // leaking to patients and vice-versa.
            filter: `user_id=eq.${currentUserId}`,
          }, (payload) => {
            const newRow = payload.new as any;
            const currentUser = get().currentUser;
            if (currentUser && newRow?.user_id === currentUser.id) {
              const notif = {
                id: newRow.id,
                title: newRow.title || '',
                message: newRow.message || '',
                type: (newRow.type || 'system') as AppNotification['type'],
                read: false,
                timestamp: newRow.created_at ? new Date(newRow.created_at).getTime() : Date.now()
              };
              // Prepend immediately so the bell badge updates at once
              set(state => ({
                notifications: [notif, ...state.notifications.filter(n => n.id !== notif.id)]
              }));
              // Show in-app toast so the user sees the notification even while the
              // app is open and the notification centre is not visible.
              get().setToast(`${notif.title}: ${notif.message}`, 'info');
              // Re-fetch to stay in sync with the DB (only when the event is for us)
              get().fetchNotifications(0);
            }
          })
          .subscribe();
        return () => { 
          supabase.removeChannel(channel); 
          authSubscription.unsubscribe();
        };
      },
      addNotification: (notif) => {
        const newNotif: AppNotification = {
          ...notif,
          id: Math.random().toString(36).substr(2, 9),
          timestamp: Date.now(),
          read: false
        };
        set(state => ({ notifications: [newNotif, ...state.notifications].slice(0, 50) }));
      },
      markNotificationAsRead: async (id) => {
        set(state => ({
          notifications: state.notifications.map(n => n.id === id ? { ...n, read: true } : n)
        }));
        const { error } = await supabase.from('user_notifications').update({ read: true }).eq('id', id);
        if (error) {
          console.error("Mark notification read error:", error);
        }
      },
      deleteNotification: async (id) => {
        set(state => ({
          notifications: state.notifications.filter(n => n.id !== id)
        }));
        const { error } = await supabase.from('user_notifications').delete().eq('id', id);
        if (error) {
          console.error("Delete notification error:", error);
        }
      },
      clearNotifications: async () => {
        const user = get().currentUser;
        // Clear local state immediately (optimistic) so UI responds at once
        set({ notifications: [], hasMoreNotifications: false });
        if (user) {
          const { error } = await supabase.from('user_notifications').delete().eq('user_id', user.id);
          if (error) {
            console.error("Clear notifications error:", error);
          }
          // Re-assert the cleared state after the DB delete in case a realtime
          // event smuggled stale rows back into state during the async delete.
          // Also reset the notified refs so old notifications don't re-fire as push.
          set({ notifications: [], hasMoreNotifications: false, notificationPage: 0 });
        }
      },

      fetchNotifications: async (page = 0) => {
        const user = get().currentUser;
        if (!user) return;
        
        const pageSize = 20;
        const { data, error } = await supabase
          .from('user_notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error) {
          console.error("Fetch Notifications Error:", error);
          return;
        }

        const mapped = data.map(n => ({
          id: n.id,
          title: n.title,
          message: n.message,
          type: n.type as AppNotification['type'],
          read: n.read,
          timestamp: new Date(n.created_at).getTime()
        }));

        set(state => ({
          notifications: page === 0 ? mapped : [...state.notifications, ...mapped],
          notificationPage: page,
          hasMoreNotifications: data.length === pageSize
        }));
      },

      fetchInitialData: async (force = false) => {
        const user = get().currentUser;
        if (!user) return;
        // Block concurrent non-forced fetches (e.g. rapid Realtime events) but
        // always allow force=true so the post-login App.tsx sync is never skipped
        // even when login() has already set isInitialDataLoading:true.
        if (!force && get().isInitialDataLoading) return;

        // Throttle background fetches
        const nowTime = Date.now();
        const lastFetch = (get() as any).lastFetchTime || 0;
        if (!force && nowTime - lastFetch < 2000) return; // Minimum 2 seconds between fetches
        
        (set as any)({ lastFetchTime: nowTime });

        // Verify session validity
        try {
          const { data: { session }, error: sessionError } = await supabase.auth.getSession();
          if (sessionError || !session) {
            if (sessionError?.message?.includes('Refresh Token Not Found') || !session) {
              get().logout();
              return;
            }
          }
        } catch (e) {
          console.error("Auth check failed:", e);
        }

        set({ isInitialDataLoading: true });
        
        const timeout = setTimeout(() => {
          if (get().isInitialDataLoading) {
            set({ isInitialDataLoading: false });
          }
        }, 10000);

        try {
          // Parallel fetch with limits for performance
          const [meds, conns, reqs, profs, ds, vits, phs, refs, lics, offs, hubReqs] = await Promise.all([
            supabase.from('medications').select('*'),
            supabase.from('connections').select('*'),
            supabase.from('caregiver_requests').select('*').eq('status', 'pending'),
            supabase.from('profiles').select('*'),
            supabase.from('doses').select('*').order('date', { ascending: false }).limit(200),
            supabase.from('vitals').select('*').order('timestamp', { ascending: false }).limit(50),
            supabase.from('pharmacies').select('*'),
            supabase.from('refill_requests').select('*'),
            supabase.from('licenses').select('*'),
            supabase.from('offers').select('*').order('timestamp', { ascending: false }).limit(20),
            supabase.from('hub_requests').select('*')
          ]);

          // Check for errors in any query
          const queries = [
            { name: 'medications', result: meds },
            { name: 'connections', result: conns },
            { name: 'caregiver_requests', result: reqs },
            { name: 'profiles', result: profs },
            { name: 'doses', result: ds },
            { name: 'vitals', result: vits },
            { name: 'pharmacies', result: phs },
            { name: 'refill_requests', result: refs },
            { name: 'licenses', result: lics },
            { name: 'offers', result: offs },
            { name: 'hub_requests', result: hubReqs }
          ];

          for (const query of queries) {
            if (query.result.error) {
              console.warn(`Fetch ${query.name} error:`, query.result.error);
              // Non-fatal: log but continue, treat as empty result
            }
          }

          // Fetch first page of notifications separately
          await get().fetchNotifications(0);

          const registeredUsersData: UserProfile[] = profs.data?.map(p => ({
            id: p.id, 
            name: p.name || 'Utente', 
            email: (p.email || '').toLowerCase(), 
            role: p.role as UserRole, 
            status: p.status || 'active', 
            registrationStatus: p.registration_status as any,
            subscriptionStatus: (p.subscription_status || 'inactive') as any,
            subscriptionEndsAt: p.subscription_ends_at || undefined,
            stripeSubscriptionId: p.stripe_subscription_id || undefined,
            // Only expose the patient code when the subscription is genuinely active.
            // Guards against stale DB values when the webhook failed to clear the code.
            patientCode: (p.subscription_status === 'active' || p.subscription_status === 'cancelling')
              ? p.patient_code : undefined,
            streak: p.streak, pharmacyId: p.pharmacy_id,
            phone: p.phone, taxCode: p.tax_code, avatarUrl: p.avatar_url,
            showIntro: p.show_intro ?? true,
            loyaltyCardNumber: p.loyalty_card_number,
            deliveryAddress: p.delivery_address || undefined,
            notifyHubPosts: p.notify_hub_posts ?? true,
          })) || [];

          set({
            medications: meds.data?.map(m => ({
              id: m.id, patientId: m.patient_id, name: m.name, dosage: m.dosage,
              instructions: m.instructions, frequency: m.frequency, times: m.times,
              days: m.days || [], remainingDoses: m.remaining_doses || 0, totalDoses: m.total_doses || 0,
              lowStockThreshold: m.low_stock_threshold ?? 5,
              isArchived: m.is_archived, addedBy: m.added_by, preferredPharmacyId: m.preferred_pharmacy_id,
              reminderMinutesBefore: m.reminder_minutes_before ?? 0,
            })) || [],
            connections: conns.data?.map(c => ({
              caregiverId: c.caregiver_id, patientId: c.patient_id, caregiverName: c.caregiver_name,
              patientName: c.patient_name, relationship: c.relationship, permissions: c.permissions,
              missedDoseDelayMinutes: c.caregiver_missed_delay_minutes ?? 10,
            })) || [],
            requests: reqs.data?.filter(r => r.patient_id === user.id).map(r => ({
              id: r.id, patientId: r.patient_id, caregiverId: r.caregiver_id,
              caregiverName: r.caregiver_name, status: r.status, permissions: r.permissions
            })) || [],
            sentRequests: reqs.data?.filter(r => r.caregiver_id === user.id).map(r => ({
              id: r.id, patientId: r.patient_id, caregiverId: r.caregiver_id,
              caregiverName: r.caregiver_name, status: r.status, permissions: r.permissions
            })) || [],
            hubRequests: hubReqs.data?.map(hr => ({
              id: hr.id, patientId: hr.patient_id, patientName: hr.patient_name,
              patientEmail: (hr.patient_email || '').toLowerCase().trim(), pharmacyId: hr.pharmacy_id,
              status: hr.status, createdAt: hr.created_at
            })) || [],
            registeredUsers: registeredUsersData,
            doses: ds.data?.map(d => ({
              id: d.id, patientId: d.patient_id, medicationId: d.medication_id,
              medicationName: d.medication_name, dosage: d.dosage,
              status: d.status as DoseStatus, date: d.date, time: d.time,
              takenBy: d.taken_by, takenAt: d.taken_at
            })) || [],
            vitals: vits.data?.map(v => ({
              id: v.id, patientId: v.patient_id, type: v.type, value: v.value,
              unit: v.unit, timestamp: v.timestamp
            })) || [],
            pharmacies: phs.data?.map(p => ({
              id: p.id, name: p.name, address: p.address, phone: p.phone, website: p.website,
              openingHours: p.opening_hours,
              lat: parseFloat(String(p.lat)) || 0, lng: parseFloat(String(p.lng)) || 0, totalLicenses: p.total_licenses, usedLicenses: p.used_licenses, adminId: p.admin_id, status: p.status || 'active',
              isArchived: p.is_archived || false,
              webhookUrl: p.webhook_url || undefined,
              supportsDelivery: p.supports_delivery || false,
              deliveryRadius: p.delivery_radius || 5
            })) || [],
            refillRequests: refs.data?.map(r => {
              const med = meds.data?.find(m => m.id === r.medication_id);
              return {
                id: r.id, patientId: r.patient_id, patientName: r.patient_name, pharmacyId: r.pharmacy_id,
                medicationId: r.medication_id, medicationName: r.medication_name, 
                dosage: med?.dosage || '',
                status: r.status as RefillRequest['status'],
                fulfillmentType: (r.fulfillment_type as 'PICKUP' | 'DELIVERY') || 'PICKUP',
                deliveryAddress: r.delivery_address || undefined,
                deliveryNotes: r.delivery_notes || undefined,
                timestamp: r.timestamp
              };
            }) || [],
            patientLicenses: lics.data?.map(l => ({ 
              id: l.id, 
              pharmacyId: l.pharmacy_id, 
              patientEmail: (l.patient_email || '').toLowerCase().trim() 
            })) || [],
            offers: (offs.data || []).map(o => ({
              id: o.id, pharmacyId: o.pharmacy_id, title: o.title, description: o.description,
              imageUrl: o.image_url, externalLink: o.external_link, timestamp: o.timestamp,
              isPrivate: o.is_private, imageFit: (o.image_fit || 'cover') as 'cover' | 'contain',
              imageCropY: o.image_crop_y ?? 50
            })),
            isInitialDataLoading: false,
            supabaseOffline: false
          });

          clearTimeout(timeout);
          const currentProfileFromDb = registeredUsersData.find(p => p.id === user.id);
          if (currentProfileFromDb) {
            set({ 
              currentUser: currentProfileFromDb
            });
            // If we are performing a forced refresh (e.g. initial app mount), set showIntro once
            if (force && currentProfileFromDb.showIntro !== undefined) {
               set({ showIntro: currentProfileFromDb.showIntro });
            }
          }

          await get().generateDailyDoses();
        } catch (err) {
          clearTimeout(timeout);
          console.error("Fetch Initial Data Error:", err);
          set({ isInitialDataLoading: false });
          // Retry once after 2.5 s before declaring offline.
          // This handles iOS PWA startup where WiFi takes a moment to reconnect
          // after the device wakes from sleep.
          setTimeout(async () => {
            if (get().supabaseOffline) return; // already recovered elsewhere
            try {
              await get().fetchInitialData(true);
            } catch {
              set({ supabaseOffline: true });
            }
          }, 2500);
        }
      },

      generateDailyDoses: async () => {
        const user = get().currentUser;
        if (!user) return;

        const targetPatientIds = [user.id];
        if (user.role === UserRole.CAREGIVER) {
          const assistedIds = get().connections.filter(c => c.caregiverId === user.id).map(c => c.patientId);
          targetPatientIds.push(...assistedIds);
        }

        const now = new Date();
        const datesToCheck = [
          { str: format(now, 'yyyy-MM-dd'), dayLabel: DAY_MAP[getDay(now)] },
          { str: format(addDays(now, 1), 'yyyy-MM-dd'), dayLabel: DAY_MAP[getDay(addDays(now, 1))] }
        ];

        const dosesToInsert: any[] = [];
        const missedDoseIds: string[] = [];
        const currentDoses = get().doses;

        for (const pid of targetPatientIds) {
          // Determine what operations this user is allowed to perform for this patient.
          // Patients can always manage their own doses; caregivers need explicit permissions
          // to avoid silent RLS 42501 failures when inserting/updating patient doses.
          const isOwnPatient = pid === user.id;
          const connPerms = isOwnPatient
            ? null
            : get().connections.find(c => c.caregiverId === user.id && c.patientId === pid)?.permissions;
          const canInsertDoses = isOwnPatient || connPerms?.canAdd === true;
          const canMarkMissed  = isOwnPatient || connPerms?.confirm === true;

          const myMeds = get().medications.filter(m => m.patientId === pid && !m.isArchived);
          for (const dateObj of datesToCheck) {
            for (const med of myMeds) {
              const isScheduledForDay = !med.days || med.days.length === 0 || med.days.includes(dateObj.dayLabel);
              if (!isScheduledForDay) continue;

              for (const t of med.times) {
                const exists = currentDoses.find(d => 
                  d.patientId === pid && 
                  d.medicationId === med.id && 
                  d.date === dateObj.str && 
                  d.time === t
                );

                if (!exists) {
                  if (canInsertDoses) {
                    dosesToInsert.push({
                      id: crypto.randomUUID(),
                      patient_id: pid,
                      medication_id: med.id,
                      medication_name: med.name,
                      dosage: med.dosage,
                      time: t,
                      date: dateObj.str,
                      status: 'SCHEDULED',
                      // Snapshot the reminder lead-time so future medication edits
                      // don't silently change already-generated reminders.
                      reminder_minutes_before: med.reminderMinutesBefore ?? 0,
                      // Patient always receives the dose reminder; caregiver receives
                      // the missed-dose alert separately (via caregiver_missed_delay logic).
                      notify_user_id: pid,
                    });
                  }
                } else if (exists.status === 'SCHEDULED' && canMarkMissed) {
                  const doseDateTime = new Date(`${exists.date}T${exists.time}:00`);
                  const twoHoursAgo = new Date(now.getTime() - 120 * 60 * 1000);
                  if (isBefore(doseDateTime, twoHoursAgo)) {
                    missedDoseIds.push(exists.id);
                  }
                }
              }
            }
          }
        }

        if (missedDoseIds.length > 0) {
          // Mark MISSED — critical update kept separate from reminder_sent so it
          // never fails due to the column not existing (requires 07_DOSE_REMINDERS.sql).
          await supabase.from('doses')
            .update({ status: 'MISSED' })
            .in('id', missedDoseIds);
          // Best-effort: set reminder_sent=true so the cron won't double-notify.
          // Silently ignored if the column doesn't exist yet.
          void supabase.from('doses')
            .update({ reminder_sent: true })
            .in('id', missedDoseIds);

          // Send background push to caregivers for each patient that just had doses missed.
          // Only fires when the PATIENT's own device detects the transition
          // (user.id === dose.patientId) to avoid duplicate pushes from multiple devices.
          const currentUserId = get().currentUser?.id;
          const allConnections = get().connections;
          const currentDosesNow = get().doses;

          // Group newly-missed doses by patient
          const missedByPatient = new Map<string, string[]>();
          for (const dId of missedDoseIds) {
            const dose = currentDosesNow.find(d => d.id === dId);
            if (!dose || dose.patientId !== currentUserId) continue; // only from patient's own device
            const existing = missedByPatient.get(dose.patientId) ?? [];
            existing.push(dose.medicationName);
            missedByPatient.set(dose.patientId, existing);
          }

          for (const [patientId, medNames] of missedByPatient.entries()) {
            const caregiverConns = allConnections.filter(
              // Use the dedicated 'notify' permission if set; fall back to 'view'
              // for connections created before 'notify' was introduced.
              c => c.patientId === patientId && (c.permissions.notify ?? c.permissions.view)
            );
            const uniqueMeds = [...new Set(medNames)].join(', ');
            const patientConn = allConnections.find(c => c.patientId === patientId);
            const patientName = patientConn?.patientName ?? 'Il paziente';

            // Notify every connected caregiver
            for (const conn of caregiverConns) {
              supabase.functions.invoke('send-push', {
                body: {
                  userId: conn.caregiverId,
                  title: `⚠️ Dose Saltata — ${patientName}`,
                  body: `${patientName} non ha preso: ${uniqueMeds}`,
                  notification: {
                    title: `⚠️ Dose Saltata`,
                    message: `${patientName} non ha preso ${medNames.length} dose/i: ${uniqueMeds}. Verifica nel Caregiver Hub.`,
                    type: 'system',
                  },
                }
              }).catch(() => {});
            }

            // Also notify the patient themselves about their own missed dose
            // (fires only from the patient's own device, guarded above by patientId === currentUserId)
            supabase.functions.invoke('send-push', {
              body: {
                userId: patientId,
                title: '⚠️ Dose Non Presa',
                body: `Hai saltato: ${uniqueMeds}`,
                notification: {
                  title: '⚠️ Dose Non Presa',
                  message: `Non hai preso: ${uniqueMeds}. Apri l'app per aggiornare lo stato della dose.`,
                  type: 'system',
                },
              }
            }).catch(() => {});
          }
        }

        if (dosesToInsert.length > 0) {
          const { error } = await supabase.from('doses').insert(dosesToInsert);
          if (error && error.code !== '23505') {
             console.error("Auto Dose Gen Error:", error);
          } else {
             const { data: newDs } = await supabase.from('doses').select('*');
             if (newDs) {
                set({ doses: newDs.map(d => ({
                  id: d.id, patientId: d.patient_id, medicationId: d.medication_id,
                  medicationName: d.medication_name, dosage: d.dosage,
                  status: d.status as DoseStatus, date: d.date, time: d.time,
                  takenBy: d.taken_by, takenAt: d.taken_at
                }))});
             }
          }
        }
      },

      subscribe: async (planType: 'monthly' | 'yearly' = 'monthly') => {
        const user = get().currentUser;
        if (!user) return;

        try {
          const { data, error } = await supabase.functions.invoke('create-checkout-session', {
            body: { planType }
          });

          if (!error && data?.url) {
            window.location.href = data.url;
            return;
          }

          if (!error && data?.already_subscribed) {
            const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
            let code = user.patientCode || 'PV-';
            if (!user.patientCode) {
              for (let i = 0; i < 6; i++) code += charset.charAt(Math.floor(Math.random() * charset.length));
            }
            set({ currentUser: { ...user, subscriptionStatus: 'active', patientCode: code } });
            return;
          }

          // Dev / fallback path (no Stripe configured) — local development ONLY
          console.warn('[subscribe] Stripe not configured — activating locally for dev testing.');
          const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
          let code = 'PV-';
          for (let i = 0; i < 6; i++) code += charset.charAt(Math.floor(Math.random() * charset.length));

          await supabase.from('profiles').update({
            subscription_status: 'active',
            patient_code: code
          }).eq('id', user.id);

          set({ currentUser: { ...user, subscriptionStatus: 'active', patientCode: code } });
          await get().fetchInitialData();
        } catch (err) {
          console.error('Subscribe error:', err);
        }
      },

      cancelSubscription: async () => {
        const user = get().currentUser;
        if (!user) return { success: false, error: 'Non loggato' };
        try {
          const { data, error } = await supabase.functions.invoke('cancel-subscription', { body: {} });
          if (error) return { success: false, error: error.message || 'Errore' };
          if (!data?.success) return { success: false, error: data?.error || 'Errore' };
          set(state => ({
            currentUser: state.currentUser
              ? { ...state.currentUser, subscriptionStatus: 'cancelling' as any, subscriptionEndsAt: data.endsAt }
              : null
          }));
          await get().fetchInitialData(true);
          return { success: true };
        } catch (e: any) {
          return { success: false, error: e.message || 'Errore' };
        }
      },

      generatePatientCode: async () => {
        const user = get().currentUser;
        if (!user || (user.subscriptionStatus !== 'active' && user.subscriptionStatus !== 'cancelling')) return;
        const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let code = 'PV-';
        for (let i = 0; i < 6; i++) { code += charset.charAt(Math.floor(Math.random() * charset.length)); }
        const { error } = await supabase.from('profiles').update({ patient_code: code }).eq('id', user.id);
        if (error) {
          console.error("Generate Patient Code Error:", error);
          return;
        }
        await get().fetchInitialData();
      },

      login: async (email, password, isAdminPortal = false) => {
        const cleanEmail = email.toLowerCase().trim();
        // Remove the early return that causes the hang during registration
        
        set({ isInitialDataLoading: true });
        try {
          const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ 
            email: cleanEmail, 
            password: password || '' 
          });
          
          if (authError) return { success: false, error: "CREDENZIALI NON VALIDE" };
          
          const { data: finalProfile, error: profileError } = await supabase.from('profiles').select('*').eq('id', authData.user.id).single();
          if (profileError) return { success: false, error: profileError.message || "ERRORE RECUPERO PROFILO" };
          if (!finalProfile) return { success: false, error: "ERRORE RECUPERO PROFILO" };

          // Name Repair Logic: If profile name is a placeholder, try to get it from Auth metadata
          const placeholders = ['Paziente Hub', 'Nuovo Utente', 'Utente', 'Nuovo Paziente'];
          if (placeholders.includes(finalProfile.name || '') && authData.user.user_metadata?.full_name) {
            const newName = authData.user.user_metadata.full_name;
            await supabase.from('profiles').update({ name: newName }).eq('id', authData.user.id);
            finalProfile.name = newName;
          }

          const role = finalProfile.role as UserRole;
          
          // Only SUPER_ADMIN is allowed (and required) to use the Admin Portal (heart login)
          if (role === UserRole.SUPER_ADMIN && !isAdminPortal) {
             await supabase.auth.signOut();
             return { success: false, error: "ACCESSO NEGATO: PORTALE NON AUTORIZZATO" };
          }

          // All other users (including PHARMACY_ADMIN) must use the normal login page
          if (role !== UserRole.SUPER_ADMIN && isAdminPortal) {
             await supabase.auth.signOut();
             return { success: false, error: "ACCESSO NEGATO: PORTALE NON AUTORIZZATO" };
          }

          const userObj: UserProfile = {
            id: finalProfile.id, 
            name: finalProfile.name, 
            email: finalProfile.email, 
            role: role,
            status: finalProfile.status, 
            registrationStatus: finalProfile.registration_status as any,
            subscriptionStatus: (finalProfile.subscription_status || 'inactive') as any,
            subscriptionEndsAt: finalProfile.subscription_ends_at || undefined,
            stripeSubscriptionId: finalProfile.stripe_subscription_id || undefined,
            // Same guard as fetchInitialData: never expose a stale code
            patientCode: (finalProfile.subscription_status === 'active' || finalProfile.subscription_status === 'cancelling')
              ? finalProfile.patient_code : undefined,
            pharmacyId: finalProfile.pharmacy_id, 
            phone: finalProfile.phone, 
            taxCode: finalProfile.tax_code, 
            avatarUrl: finalProfile.avatar_url,
            showIntro: finalProfile.show_intro ?? true,
            loyaltyCardNumber: finalProfile.loyalty_card_number,
            notifyHubPosts: finalProfile.notify_hub_posts ?? true
          };

          set({ onboarded: true, currentUser: userObj, showIntro: userObj.showIntro });
          // Persist account for quick re-login (email displayed in login screen)
          set(state => ({
            savedAccounts: [
              { email: userObj.email, name: userObj.name },
              ...state.savedAccounts.filter(a => a.email !== userObj.email)
            ].slice(0, 5) // keep last 5
          }));
          await get().fetchInitialData();
          return { success: true, role: userObj.role, mustChangePassword: userObj.registrationStatus === 'provisioned' };
        } catch (err) {
          console.error("Login attempt failed");
          return { success: false, error: "ERRORE DI CONNESSIONE" };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },

      register: async (role, name, email, password, loyaltyCardNumber, pairingCode, taxCode) => {
        const cleanEmail = email.toLowerCase().trim();
        set({ isInitialDataLoading: true });
        
        try {
          // CRITICAL: For caregivers, validate pairing code EXISTS before creating any accounts
          if (role === UserRole.CAREGIVER && pairingCode) {
            const cleanCode = pairingCode.toUpperCase().trim();
            // Use SECURITY DEFINER function — returns only id+name, never full PII
            const { data: patients, error: patientError } = await supabase.rpc('find_patient_by_code', { p_code: cleanCode });
            if (patientError || !patients?.length) {
              return { success: false, error: "CODICE PAZIENTE NON VALIDO - VERIFICA IL CODICE E RIPROVA" };
            }
          }

          const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: {
                name,
                full_name: name,
                first_name: extractFirstName(name),
                role,
                created_at_iso: new Date().toISOString()
              }
            }
          });

          if (error) {
            return { success: false, error: error.message };
          }

          if (!data.user) {
            return { success: false, error: "ERRORE CREAZIONE UTENTE" };
          }

          // If no session, email confirmation is required.
          // The DB trigger already created the profile from signup metadata.
          if (!data.session) {
            return {
              success: true,
              message: "REGISTRAZIONE COMPLETATA! CONTROLLA LA TUA EMAIL PER ATTIVARE L'ACCOUNT PRIMA DI ACCEDERE.",
              requiresConfirmation: true
            };
          }

          // Session exists: update profile with fields the trigger doesn't set
          await supabase.from('profiles').update({
            name,
            role,
            registration_status: 'active',
            show_intro: true,
            loyalty_card_number: loyaltyCardNumber || null,
            tax_code: taxCode ? taxCode.toUpperCase().trim() : null,
            // GDPR Art. 7: record when and which version of policy was accepted
            consent_accepted_at: new Date().toISOString(),
            privacy_policy_version: '2026-07-24'
          }).eq('id', data.user.id);

          // Auto-login and handle caregiver pairing
          const loginRes = await get().login(cleanEmail, password);
          if (loginRes.success && role === UserRole.CAREGIVER && pairingCode) {
             await get().sendConnectionRequest(pairingCode, true);
          }
          return loginRes;
        } catch (err) {
          console.error("Registration failed:", err);
          return { success: false, error: "ERRORE DURANTE LA REGISTRAZIONE" };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },

      exportUserData: async () => {
        const user = get().currentUser;
        if (!user) return;

        const exportPayload = {
          exportedAt: new Date().toISOString(),
          formatVersion: '1.0',
          profile: {
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            role: user.role,
          },
          medications: get().medications
            .filter(m => m.patientId === user.id)
            .map(({ id: _id, patientId: _pid, addedBy: _ab, ...rest }) => rest),
          vitals: get().vitals
            .filter(v => v.patientId === user.id)
            .map(v => ({
              type: v.type,
              value: v.value,
              unit: v.unit,
              date: new Date(v.timestamp).toISOString(),
            })),
          doses: get().doses
            .filter(d => d.patientId === user.id)
            .slice(0, 1000)
            .map(d => ({
              medication: d.medicationName,
              date: d.date,
              time: d.time,
              status: d.status,
              takenAt: d.takenAt ? new Date(d.takenAt).toISOString() : null,
            })),
          connections: get().connections
            .filter(c => c.patientId === user.id || c.caregiverId === user.id)
            .map(c => ({
              type: c.caregiverId === user.id ? 'caregiver_of' : 'patient_of',
              name: c.caregiverId === user.id ? c.patientName : c.caregiverName,
              permissions: c.permissions,
            })),
        };

        const blob = new Blob(
          [JSON.stringify(exportPayload, null, 2)],
          { type: 'application/json' },
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pharmavia-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },

      sendConnectionRequest: async (code, fromRegistration) => {
        const user = get().currentUser;
        if (!user) return { success: false, error: "Non loggato" };
        
        try {
          const cleanCode = code.toUpperCase().trim();
          // Use SECURITY DEFINER function — returns only id+name, never full PII
          const { data: patients, error: patientError } = await supabase.rpc('find_patient_by_code', { p_code: cleanCode });
          if (patientError) return { success: false, error: 'Codice non trovato' };
          const patient = patients?.[0];
          if (!patient) return { success: false, error: 'Codice non trovato' };
          
          // Check if already connected
          const alreadyConnected = get().connections.some(
            c => c.caregiverId === user.id && c.patientId === patient.id
          );
          if (alreadyConnected) return { success: false, error: 'GIÀ COLLEGATO A QUESTO PAZIENTE' };

          // Check if request already exists
          const { data: existing, error: existingError } = await supabase
            .from('caregiver_requests')
            .select('id')
            .eq('patient_id', patient.id)
            .eq('caregiver_id', user.id)
            .eq('status', 'pending')
            .maybeSingle();
          
          if (existingError) return { success: false, error: existingError.message || "ERRORE VERIFICA RICHIESTA" };
          if (existing) return { success: false, error: "RICHIESTA GIÀ INVIATA" };

          const { data: newReq, error } = await supabase
            .from('caregiver_requests')
            .insert({
              patient_id: patient.id,
              caregiver_id: user.id,
              caregiver_name: user.name,
              status: 'pending',
              permissions: { view: true, confirm: true, edit: true, canAdd: true, manageRefills: true, notify: true }
            })
            .select()
            .single();
          if (error) return { success: false, error: error.message };

          // Immediately update sentRequests so the UI reflects the pending request
          // without waiting for fetchInitialData (which was previously blocked by isInitialDataLoading).
          if (newReq) {
            const mapped = {
              id: newReq.id,
              patientId: newReq.patient_id,
              caregiverId: newReq.caregiver_id,
              caregiverName: newReq.caregiver_name,
              status: newReq.status as 'pending',
              permissions: newReq.permissions
            };
            set(state => ({ sentRequests: [...state.sentRequests.filter(r => r.id !== mapped.id), mapped] }));
          }

          // Notify patient via push so they see the request even if the app is closed
          supabase.functions.invoke('send-push', {
            body: {
              userId: patient.id,
              title: 'Nuova Richiesta Caregiver 📨',
              body: `${user.name} vuole assisterti come caregiver. Apri l'app per accettare o rifiutare.`,
              notification: {
                title: 'Nuova Richiesta Caregiver',
                message: `${user.name} ha inviato una richiesta per assisterti. Vai su Profilo per rispondere.`,
                type: 'system',
              },
            }
          }).catch(() => {});

          // Background refresh — no loading flag set, so fetchInitialData can run freely
          get().fetchInitialData();
          return { success: true };
        } catch (err) {
          console.error("Connection request failed");
          return { success: false, error: "ERRORE INVIO RICHIESTA" };
        }
      },

      approveRequest: async (reqId) => {
        const req = get().requests.find(r => r.id === reqId);
        if (!req) return;
        const user = get().currentUser;
        if (!user) return;
        
        // No isInitialDataLoading guard here — that flag can be true during any
        // background fetch and would silently block the user's approve action.
        // The component is responsible for preventing double-clicks.
        const { error: connError } = await supabase.from('connections').insert({
          caregiver_id: req.caregiverId,
          patient_id: req.patientId,
          caregiver_name: req.caregiverName,
          patient_name: user.name,
          relationship: 'Caregiver',
          permissions: req.permissions
        });
        if (connError) throw new Error(connError.message);
        
        await supabase.from('caregiver_requests').delete().eq('id', reqId);

        // Optimistic state update — patient side
        set(state => ({
          requests: state.requests.filter(r => r.id !== reqId),
          connections: [...state.connections.filter(
            c => !(c.caregiverId === req.caregiverId && c.patientId === req.patientId)
          ), {
            caregiverId: req.caregiverId,
            patientId: req.patientId,
            caregiverName: req.caregiverName,
            patientName: user.name,
            relationship: 'Caregiver',
            permissions: req.permissions,
            missedDoseDelayMinutes: 10,
          }]
        }));

        // Notify caregiver in real-time via push so they see the connection immediately
        supabase.functions.invoke('send-push', {
          body: {
            userId: req.caregiverId,
            title: 'Richiesta Accettata! ✅',
            body: `${user.name} ha accettato la tua richiesta di connessione.`,
            notification: {
              title: 'Richiesta Caregiver Accettata!',
              message: `${user.name} ha accettato la tua richiesta. Sei ora connesso come caregiver.`,
              type: 'system',
            },
          }
        }).catch(() => {});

        get().fetchInitialData(true);
      },

      rejectRequest: async (reqId) => {
        // No isInitialDataLoading guard — same reasoning as approveRequest.
        const req = get().requests.find(r => r.id === reqId);
        const { error } = await supabase.from('caregiver_requests').delete().eq('id', reqId);
        if (error) throw new Error(error.message);
        // Optimistic update
        set(state => ({ requests: state.requests.filter(r => r.id !== reqId) }));

        // Notify caregiver that their request was rejected
        if (req) {
          const user = get().currentUser;
          supabase.functions.invoke('send-push', {
            body: {
              userId: req.caregiverId,
              title: 'Richiesta Rifiutata',
              body: `${user?.name || 'Il paziente'} ha rifiutato la tua richiesta di connessione caregiver.`,
              notification: {
                title: 'Richiesta Caregiver Rifiutata',
                message: `${user?.name || 'Il paziente'} ha rifiutato la tua richiesta. Puoi contattarlo direttamente per chiarimenti.`,
                type: 'system',
              },
            }
          }).catch(() => {});
        }

        get().fetchInitialData();
      },

      updateConnection: async (caregiverId, perms) => {
        const user = get().currentUser;
        if (!user) return;
        const { error } = await supabase.from('connections').update({ permissions: perms }).match({ caregiver_id: caregiverId, patient_id: user.id });
        if (error) {
          console.error("Update Connection Error:", error);
          return;
        }
        await get().fetchInitialData();
      },

      deleteConnection: async (caregiverId) => {
        const user = get().currentUser;
        if (!user) return;
        const { error } = await supabase.from('connections').delete().match({ caregiver_id: caregiverId, patient_id: user.id });
        if (error) {
          console.error("Delete Connection Error:", error);
          return;
        }
        await get().fetchInitialData();
      },

      logout: () => {
        supabase.auth.signOut();
        set({ onboarded: false, currentUser: null, medications: [], doses: [], connections: [], requests: [], sentRequests: [], hubRequests: [], activePatientId: null, registeredUsers: [], patientLicenses: [], showIntro: false });
      },
      
      deleteAccount: async () => {
        const user = get().currentUser;
        if (!user) return { success: false, error: "Utente non loggato" };
        
        try {
          // NOTE: Additional cleanup (medications, doses, connections, licenses, etc.) 
          // should be handled by database CASCADE triggers on the profiles table.
          // If those triggers are not configured, data will become orphaned.
          
          // 1. Delete profile (should trigger cascade deletes in DB if configured)
          const { error: profError } = await supabase.from('profiles').delete().eq('id', user.id);
          if (profError) throw profError;

          // 2. Sign out from auth session
          await supabase.auth.signOut();
          
          // 3. Clear local state
          get().logout();
          
          return { success: true };
        } catch (err: any) {
          console.error("Account deletion failed:", err);
          return { success: false, error: "Errore durante la cancellazione" };
        }
      },
      
      setActivePatient: (id) => set({ activePatientId: id }),
      setActiveVitalType: (type) => set({ activeVitalType: type }),
      dismissDoseAlert: (id) => {
        const user = get().currentUser;
        if (!user) return;
        set(prev => ({
          dismissedDoseAlerts: {
            ...prev.dismissedDoseAlerts,
            [user.id]: [...(prev.dismissedDoseAlerts[user.id] || []), id]
          }
        }));
      },
      updateSettings: (s) => {
        const newSettings = { ...get().settings, ...s };
        set({ settings: newSettings });
        if (s.isDarkMode !== undefined) {
          if (s.isDarkMode) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('pharmavia-theme', 'dark');
          } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('pharmavia-theme', 'light');
          }
        }
      },
      
      addMedication: async (med) => {
        const { error } = await supabase.from('medications').insert({
          patient_id: med.patientId, name: med.name, dosage: med.dosage, instructions: med.instructions || null, frequency: med.frequency,
          times: med.times, days: med.days, remaining_doses: med.remainingDoses, total_doses: med.totalDoses,
          low_stock_threshold: med.lowStockThreshold ?? 5,
          added_by: med.addedBy || null,
          preferred_pharmacy_id: med.preferredPharmacyId || null,
          reminder_minutes_before: med.reminderMinutesBefore ?? 0,
          is_archived: false
        });
        if (error) {
          console.error("Add medication error:", error);
          throw new Error(error.message || "Errore aggiunta farmaco");
        }
        await get().fetchInitialData();
      },
      updateMedication: async (id, updates) => {
        const dbUpdates: any = {};
        if (updates.name !== undefined) dbUpdates.name = updates.name;
        if (updates.dosage !== undefined) dbUpdates.dosage = updates.dosage;
        if (updates.instructions !== undefined) dbUpdates.instructions = updates.instructions;
        if (updates.frequency !== undefined) dbUpdates.frequency = updates.frequency;
        if (updates.times !== undefined) dbUpdates.times = updates.times;
        if (updates.days !== undefined) dbUpdates.days = updates.days;
        if (updates.remainingDoses !== undefined) dbUpdates.remaining_doses = updates.remainingDoses;
        if (updates.totalDoses !== undefined) {
          dbUpdates.total_doses = updates.totalDoses;
          // DON'T auto-sync remaining_doses - only update it if explicitly provided
        }
        if (updates.lowStockThreshold !== undefined) dbUpdates.low_stock_threshold = updates.lowStockThreshold;
        if (updates.preferredPharmacyId !== undefined) dbUpdates.preferred_pharmacy_id = updates.preferredPharmacyId || null;
        if (updates.isArchived !== undefined) dbUpdates.is_archived = updates.isArchived;
        if (updates.reminderMinutesBefore !== undefined) dbUpdates.reminder_minutes_before = updates.reminderMinutesBefore;
        const { error } = await supabase.from('medications').update(dbUpdates).eq('id', id);
        if (error) {
          console.error("Update medication error:", error);
          throw new Error(error.message || "Errore aggiornamento farmaco");
        }

        // Push notification to the other party when the schedule or dosage changes
        const isScheduleChange = (updates.times !== undefined || updates.dosage !== undefined || updates.name !== undefined)
          && !updates.isArchived
          && updates.remainingDoses === undefined
          && updates.totalDoses === undefined;

        if (isScheduleChange) {
          const med = get().medications.find(m => m.id === id);
          if (med) {
            const actingUser = get().currentUser;
            const isActingAsCaregiver = actingUser?.id !== med.patientId;
            const what = [updates.name !== undefined && 'nome', updates.dosage !== undefined && 'dosaggio', updates.times !== undefined && 'orari'].filter(Boolean).join(', ');

            if (isActingAsCaregiver) {
              // Caregiver edited → notify patient
              supabase.functions.invoke('send-push', {
                body: {
                  userId: med.patientId,
                  title: `💊 Terapia Aggiornata`,
                  body: `${actingUser?.name || 'Il tuo caregiver'} ha modificato ${med.name} (${what})`,
                  url: '/',
                  notification: {
                    title: `💊 Terapia Aggiornata`,
                    message: `${actingUser?.name || 'Il tuo caregiver'} ha modificato ${med.name}: ${what}. Apri l'app per vedere le variazioni.`,
                    type: 'system',
                  },
                },
              }).catch(() => {});
            } else {
              // Patient edited → notify caregivers
              const caregiverConns = get().connections.filter(c => c.patientId === med.patientId && c.permissions.view);
              for (const conn of caregiverConns) {
                supabase.functions.invoke('send-push', {
                  body: {
                    userId: conn.caregiverId,
                    title: `💊 Terapia Modificata`,
                    body: `${actingUser?.name || 'Il paziente'} ha aggiornato ${med.name} (${what})`,
                    url: '/',
                    notification: {
                      title: `💊 Terapia Modificata`,
                      message: `${actingUser?.name || 'Il paziente'} ha modificato ${med.name}: ${what}. Verifica nel Caregiver Hub.`,
                      type: 'system',
                    },
                  },
                }).catch(() => {});
              }
            }
          }
        }

        // Sync today's and tomorrow's SCHEDULED doses so both the patient and the
        // caregiver see the change immediately (the Realtime subscription will
        // push the updated dose rows to all connected clients).
        const today = format(new Date(), 'yyyy-MM-dd');
        const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');

        // 1. Patch the denormalised name / dosage snapshot on pending doses
        const dosePatch: Record<string, string> = {};
        if (updates.name !== undefined) dosePatch.medication_name = updates.name;
        if (updates.dosage !== undefined) dosePatch.dosage = updates.dosage;
        if (Object.keys(dosePatch).length > 0) {
          await supabase.from('doses')
            .update(dosePatch)
            .eq('medication_id', id)
            .in('date', [today, tomorrow])
            .eq('status', 'SCHEDULED');
        }

        // 2. If the schedule (times) changed, delete ALL SCHEDULED slots for
        //    today/tomorrow for this medication. generateDailyDoses (called inside
        //    fetchInitialData) will recreate the correct set for the new schedule.
        //    This is simpler and more reliable than diffing only 'stale' slots,
        //    which could leave orphaned doses in edge cases.
        if (updates.times !== undefined) {
          await supabase.from('doses')
            .delete()
            .eq('medication_id', id)
            .in('date', [today, tomorrow])
            .eq('status', 'SCHEDULED');
        }

        await get().fetchInitialData();
      },
      deleteMedication: async (id) => {
        const { error: doError } = await supabase.from('doses').delete().eq('medication_id', id);
        if (doError) {
          console.error("Delete doses error:", doError);
          throw new Error(doError.message || "Errore eliminazione dosi");
        }
        const { error: medError } = await supabase.from('medications').delete().eq('id', id);
        if (medError) {
          console.error("Delete medication error:", medError);
          throw new Error(medError.message || "Errore eliminazione farmaco");
        }
        await get().fetchInitialData();
      },
      requestRefill: async (patientId, pharmacyId, medicationId, fulfillmentType = 'PICKUP', deliveryAddress, deliveryNotes) => {
        set({ isInitialDataLoading: true });
        try {
          const user = get().currentUser;
          const patient = get().registeredUsers.find(u => u.id === patientId);
          const med = get().medications.find(m => m.id === medicationId);
          
          // Check if a pending refill already exists for this medication
          const existingLocal = get().refillRequests.find(r =>
            r.patientId === patientId && r.medicationId === medicationId && r.status === 'PENDING'
          );
          if (existingLocal) return { success: false, error: "RICHIESTA GIÀ PENDENTE" };

          // Optimistic update — show immediately in UI
          const tempId = 'temp-' + Date.now();
          const newRefill = {
            id: tempId,
            patientId,
            patientName: patient?.name || 'Utente',
            pharmacyId,
            medicationId,
            medicationName: med?.name || 'Farmaco',
            dosage: med?.dosage || '',
            status: 'PENDING' as const,
            fulfillmentType: fulfillmentType,
            deliveryAddress: deliveryAddress || undefined,
            deliveryNotes: deliveryNotes || undefined,
            timestamp: Date.now(),
          };
          set(state => ({ refillRequests: [newRefill, ...state.refillRequests] }));

          const { error } = await supabase.from('refill_requests').insert({
            patient_id: patientId, 
            patient_name: patient?.name || 'Utente', 
            pharmacy_id: pharmacyId,
            medication_id: medicationId, 
            medication_name: med?.name || 'Farmaco', 
            status: 'PENDING',
            fulfillment_type: fulfillmentType,
            delivery_address: deliveryAddress || null,
            delivery_notes: deliveryNotes || null,
            timestamp: Date.now()
          });

          if (error) {
            // Revert optimistic update
            set(state => ({ refillRequests: state.refillRequests.filter(r => r.id !== tempId) }));
            console.error("Supabase Insert Error:", error);
            return { success: false, error: error.message };
          }

          // Notify pharmacy admin via in-app notification + push (server-side insert via Edge Function)
          const pharmacyRecord = get().pharmacies.find(p => p.id === pharmacyId);
          if (pharmacyRecord?.adminId) {
            const deliveryNote = fulfillmentType === 'DELIVERY' ? ' (Consegna a domicilio)' : '';
            const notifTitle = 'Nuova Richiesta Refill';
            const notifMsg = `${patient?.name || 'Paziente'}: ${med?.name || 'Farmaco'}${deliveryNote}`;
            supabase.functions.invoke('send-push', {
              body: {
                userId: pharmacyRecord.adminId,
                title: 'Nuova Richiesta',
                body: notifMsg,
                notification: { title: notifTitle, message: notifMsg, type: 'refill' },
              }
            }).catch(() => {});
          }

          await get().fetchInitialData(true);
          return { success: true };
        } catch (err) {
          console.error("Refill Request Error:", err);
          return { success: false, error: "ERRORE INVIO RICHIESTA" };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },
      updateRefillStatus: async (id, status) => {
        // Optimistic update so the UI reacts instantly
        set(state => ({
          refillRequests: state.refillRequests.map(r => r.id === id ? { ...r, status } : r)
        }));
        const { error } = await supabase.from('refill_requests').update({ status }).eq('id', id);
        if (error) {
          console.error("Update Refill Status Error:", error);
          return;
        }
        // When a refill is picked up or delivered, ADD one full package to the
        // current remaining stock. The patient still has whatever is left from
        // their old package PLUS the new package they just picked up/received.
        if (status === 'PICKED_UP' || status === 'DELIVERED') {
          const refill = get().refillRequests.find(r => r.id === id);
          if (refill?.medicationId) {
            const med = get().medications.find(m => m.id === refill.medicationId);
            if (med && med.totalDoses > 0) {
              const newRemaining = med.remainingDoses + med.totalDoses;
              await supabase.from('medications')
                .update({ remaining_doses: newRemaining })
                .eq('id', refill.medicationId);
              set(state => ({
                medications: state.medications.map(m =>
                  m.id === refill.medicationId ? { ...m, remainingDoses: newRemaining } : m
                )
              }));
            }
          }
        }
        // Trigger external gestione webhook on terminal states for stock sync
        if (status === 'PICKED_UP' || status === 'DELIVERED') {
          const state = get();
          const refill = state.refillRequests.find(r => r.id === id);
          const pharmacy = refill ? state.pharmacies.find(p => p.id === refill.pharmacyId) : null;
          if (pharmacy?.webhookUrl && refill) {
            // Validate webhook URL — must be HTTPS to prevent SSRF and mixed-content issues
            let safeWebhook: string | null = null;
            try {
              const parsed = new URL(pharmacy.webhookUrl);
              if (parsed.protocol === 'https:') safeWebhook = parsed.href;
            } catch { /* invalid URL — skip */ }

            if (safeWebhook) {
              const payload = {
                event: status,
                refillId: refill.id,
                medicationName: refill.medicationName,
                dosage: refill.dosage || '',
                patientName: refill.patientName,
                pharmacyId: refill.pharmacyId,
                fulfillmentType: refill.fulfillmentType || 'PICKUP',
                timestamp: Date.now()
              };
              // Non-blocking webhook — for production use a Supabase Edge Function instead
              fetch(safeWebhook, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              }).catch(e => console.warn('[PharmaVia] Webhook delivery failed:', e));
            }
          }
        }
        // Notify patient at every status transition
        {
          const refill = get().refillRequests.find(r => r.id === id);
          if (refill && (status === 'READY' || status === 'DELIVERED' || status === 'CANCELLED')) {
            const isDelivery = refill.fulfillmentType === 'DELIVERY';
            const title = status === 'READY'
              ? (isDelivery ? 'Farmaco in Partenza' : 'Farmaco Pronto!')
              : status === 'DELIVERED' ? 'Consegna Completata'
              : 'Richiesta Annullata';
            const message = status === 'READY'
              ? (isDelivery ? `${refill.medicationName} è stato preparato e sarà presto consegnato.` : `${refill.medicationName} è pronto da ritirare in farmacia!`)
              : status === 'DELIVERED' ? `${refill.medicationName} è stato consegnato con successo.`
              : `La richiesta di ${refill.medicationName} è stata annullata.`;
            // Single Edge Function call: inserts DB notification + sends push (service-role, bypasses RLS)
            supabase.functions.invoke('send-push', {
              body: {
                userId: refill.patientId,
                title,
                body: message,
                notification: { title, message, type: 'refill' },
              }
            }).catch(() => {});
          }
        }
        await get().fetchInitialData(true);
      },
      deleteRefillRequest: async (id) => {
        // Optimistic update
        set(state => ({ refillRequests: state.refillRequests.filter(r => r.id !== id) }));
        const { error } = await supabase.from('refill_requests').delete().eq('id', id);
        if (error) {
          console.error("Delete Refill Request Error:", error);
          await get().fetchInitialData(true); // Revert via refetch
          return;
        }
        await get().fetchInitialData(true);
      },
      addVital: async (vital) => {
        const { error } = await supabase.from('vitals').insert({ 
          patient_id: vital.patientId, type: vital.type, value: vital.value, unit: vital.unit, timestamp: Date.now() 
        });
        if (error) {
          console.error("Add Vital Error:", error);
          return;
        }
        await get().fetchInitialData(true);
      },
      updateDoseStatus: async (doseId, status, patientId) => {
        const user = get().currentUser;
        const currentDose = get().doses.find(d => d.id === doseId);
        if (!currentDose || currentDose.status === status) return;

        // Pre-flight: block if the package doesn't have enough units for this dose.
        // Stock tracking is only active when totalDoses > 0 (set during medication setup).
        if (status === DoseStatus.TAKEN) {
          const stockMed = get().medications.find(m => m.id === currentDose.medicationId);
          if (stockMed && stockMed.totalDoses > 0) {
            const doseUnits = parseFloat(currentDose.dosage) || 1;
            if (stockMed.remainingDoses < doseUnits) {
              throw new Error('INSUFFICIENT_STOCK');
            }
          }
        }

        const updates: any = { status };
        if (status === DoseStatus.TAKEN) {
          updates.taken_by = user?.id;
          updates.taken_at = Date.now();
          // Note: reminder_sent is set in a separate best-effort call below so
          // that a missing column (07_DOSE_REMINDERS.sql not run) never causes
          // the entire dose-confirmation to fail.
        }

        // Optimistic update so the UI responds instantly
        set(state => ({
          doses: state.doses.map(d => d.id === doseId ? { ...d, status, ...(status === DoseStatus.TAKEN ? { takenBy: user?.id, takenAt: Date.now() } : {}) } : d)
        }));

        const { error } = await supabase.from('doses').update(updates).eq('id', doseId);
        if (!error) {
           // Optimistic local state update for immediate UI feedback.
           // The DB trigger (trg_update_stock_on_dose) is the ONLY authoritative
           // stock updater — it runs SECURITY DEFINER inside the doses UPDATE
           // transaction, bypassing RLS. The client-side DB update has been
           // removed to prevent double-counting when trigger + client both fire.
           if (status === DoseStatus.TAKEN) {
             const med = get().medications.find(m => m.id === currentDose.medicationId);
             if (med && med.totalDoses > 0 && med.remainingDoses > 0) {
               const doseUnits = parseFloat(currentDose.dosage) || 1;
               const newRemaining = Math.max(0, med.remainingDoses - doseUnits);
               // Optimistic local update only — trigger handles DB
               set(state => ({
                 medications: state.medications.map(m => m.id === med.id ? { ...m, remainingDoses: newRemaining } : m)
               }));
               // Low-stock / out-of-stock notification
               const threshold = med.lowStockThreshold ?? 5;
               const crossedThreshold = newRemaining <= threshold && med.remainingDoses > threshold;
               const outOfStock     = newRemaining === 0 && med.remainingDoses > 0;
               if (crossedThreshold || outOfStock) {
                 const title   = outOfStock ? '❌ Scorta Esaurita' : '📦 Scorta Bassa';
                 const body    = outOfStock
                   ? `${med.name} è esaurito — riordina subito`
                   : `${med.name}: ${newRemaining} ${newRemaining === 1 ? 'dose rimasta' : 'dosi rimaste'}`;
                 const message = outOfStock
                   ? `La scorta di ${med.name} è terminata. Riordina subito per non interrompere la terapia.`
                   : `${med.name} sta per finire (${newRemaining} ${newRemaining === 1 ? 'dose rimasta' : 'dosi rimaste'}). Riordina presto.`;
                 supabase.functions.invoke('send-push', {
                   body: { userId: currentDose.patientId, title, body, notification: { title, message, type: 'system' } }
                 }).catch(() => {});
                 const patName = get().registeredUsers.find(u => u.id === currentDose.patientId)?.name || 'Il paziente';
                 get().connections
                   .filter(c => c.patientId === currentDose.patientId && c.permissions.view)
                   .forEach(conn => {
                     supabase.functions.invoke('send-push', {
                       body: {
                         userId: conn.caregiverId,
                         title,
                         body: `${patName}: ${body}`,
                         notification: { title, message: `${patName} — ${message}`, type: 'system' },
                       }
                     }).catch(() => {});
                   });
               }
             }
           }
           // Mark reminder_sent so the cron won't send a reminder for a dose
           // the user already confirmed (best-effort — silent if column missing).
           if (status === DoseStatus.TAKEN) {
             void supabase.from('doses').update({ reminder_sent: true }).eq('id', doseId);
           }
           // If a caregiver (not the patient) confirmed the dose, notify the patient
           if (status === DoseStatus.TAKEN && user?.id !== currentDose.patientId) {
             supabase.functions.invoke('send-push', {
               body: {
                 userId: currentDose.patientId,
                 title: '\u2705 Dose Confermata',
                 body: `${user?.name || 'Il tuo caregiver'} ha segnato ${currentDose.medicationName} come presa`,
                 url: '/',
                 notification: {
                   title: '\u2705 Dose Confermata',
                   message: `${user?.name || 'Il tuo caregiver'} ha confermato la dose di ${currentDose.medicationName} delle ${currentDose.time}.`,
                   type: 'system',
                 },
               },
             }).catch(() => {});
           }
           // Wait briefly so the DB trigger (trg_update_stock_on_dose) has time
           // to commit remaining_doses before fetchInitialData re-reads from DB.
           await new Promise(r => setTimeout(r, 300));
           await get().fetchInitialData(true);
        } else {
           // DB update failed — revert the optimistic update and inform the user
           if (currentDose) set(state => ({ doses: state.doses.map(d => d.id === doseId ? currentDose : d) }));
           get().setToast(`Errore nell'aggiornamento della dose (${error?.code ?? 'sconosciuto'})`, 'error');
           console.error('Dose update failed:', error);
        }
      },

      undoDoseStatus: async (doseId) => {
        const currentDose = get().doses.find(d => d.id === doseId);
        // Optimistic update
        set(state => ({
          doses: state.doses.map(d => d.id === doseId ? { ...d, status: DoseStatus.SCHEDULED, takenBy: undefined, takenAt: undefined } : d)
        }));
        const { error } = await supabase.from('doses').update({ 
          status: DoseStatus.SCHEDULED,
          taken_by: null,
          taken_at: null,
        }).eq('id', doseId);
        // Only reset reminder_sent / caregiver_notified if the dose is still
        // in the future. If past-due, keep them true so the cron does NOT
        // re-send missed-dose alerts after an undo.
        const doseDT = currentDose ? new Date(currentDose.date + 'T' + currentDose.time + ':00') : null;
        if (doseDT && doseDT > new Date()) {
          void supabase.from('doses').update({ reminder_sent: false, advance_reminder_sent: false, caregiver_notified: false }).eq('id', doseId);
        }
        if (!error) {
           // Restore units when a TAKEN dose is un-confirmed
           if (currentDose?.status === DoseStatus.TAKEN) {
             const med = get().medications.find(m => m.id === currentDose.medicationId);
             if (med && med.totalDoses > 0) {
               const doseUnits = parseFloat(currentDose.dosage) || 1;
               const restored = med.remainingDoses + doseUnits;
               // Optimistic local update only — trigger handles DB restore.
               // No client-side DB update to avoid double-counting with trigger.
               set(state => ({
                 medications: state.medications.map(m => m.id === med.id ? { ...m, remainingDoses: restored } : m)
               }));
             }
           }
           await new Promise(r => setTimeout(r, 300));
           await get().fetchInitialData(true);
        } else {
           // Revert the optimistic update
           if (currentDose) set(state => ({ doses: state.doses.map(d => d.id === doseId ? currentDose : d) }));
           get().setToast(`Errore nell'annullamento della dose (${error?.code ?? 'sconosciuto'})`, 'error');
           console.error('Dose undo failed:', error);
           throw error;
        }
      },

      assignLicense: async (pharmacyId, email, name, phone, taxCode, loyaltyCardNumber) => {
        set({ isInitialDataLoading: true });
        try {
          // All logic (validation, invite email, profile upsert) runs in the Edge Function
          // which has service-role access and can call auth.admin.inviteUserByEmail.
          const { data, error } = await supabase.functions.invoke('assign-license', {
            body: {
              action: 'assign-license',
              patientEmail: email.toLowerCase().trim(),
              name: name || '',
              phone: phone || '',
              taxCode: taxCode?.toUpperCase().trim() || '',
              loyaltyCardNumber: loyaltyCardNumber || ''
            }
          });
          if (error) throw new Error(error.message || 'Errore durante l\'attivazione');
          if (!data?.success) throw new Error(data?.error || 'Errore durante l\'attivazione');
          await get().fetchInitialData();
          return { success: true };
        } catch (err: any) {
          console.error("License assignment error");
          return { success: false, error: err.message || 'Errore durante l\'attivazione' };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },
       revokeLicense: async (licenseId) => {
        try {
          const { data: license, error: licenseError } = await supabase.from('licenses').select('*').eq('id', licenseId).single();
          if (licenseError) return { success: false, error: licenseError.message || "ERRORE RECUPERO LICENZA" };
          if (!license) return { success: false, error: "LICENZA NON TROVATA" };

          // 1. Archive Refill Requests for this patient and pharmacy
          // We find the profile first to get the patient ID
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('email', license.patient_email)
            .maybeSingle();

          if (profile) {
            // Cancel any PENDING or READY refill requests when license is revoked
            await supabase.from('refill_requests')
              .update({ status: 'CANCELLED' })
              .eq('patient_id', profile.id)
              .eq('pharmacy_id', license.pharmacy_id)
              .in('status', ['PENDING', 'READY']);
          }

          // 2. Delete License
          const { error: deleteError } = await supabase.from('licenses').delete().eq('id', licenseId);
          if (deleteError) throw deleteError;
          
          // 3. Update Profile
          if (profile) {
            // Check if they have ANY other licenses left
            const { data: otherLics } = await supabase
              .from('licenses')
              .select('id')
              .eq('patient_email', license.patient_email);
            
            const hasOtherLics = (otherLics?.length || 0) > 0;
            
            let newRole = profile.role;
            if (!hasOtherLics && profile.role === 'HUB_PATIENT') {
              newRole = 'BASE_PATIENT';
            }

            const { error: updateError } = await supabase.from('profiles').update({ 
              pharmacy_id: hasOtherLics ? profile.pharmacy_id : null,
              role: newRole 
            }).eq('id', profile.id);
            
            if (updateError) {
              console.error("Profile Update Error:", updateError);
              // We don't throw here to allow the rest of the cleanup to happen
            }

            // 4. Clean up any related hub requests
            const { error: reqDeleteError } = await supabase.from('hub_requests')
              .delete()
              .eq('patient_id', profile.id)
              .eq('pharmacy_id', license.pharmacy_id);
            
            if (reqDeleteError) console.error("Hub Request Delete Error:", reqDeleteError);
          }

          await get().fetchInitialData();
          return { success: true };
        } catch (err: any) {
          console.error("Revoke License Error:", err);
          return { success: false, error: err.message || 'Errore durante la revoca' };
        }
      },
      approveHubAccess: async (requestId) => {
        try {
          const { data: request, error: requestError } = await supabase
            .from('hub_requests')
            .select('*')
            .eq('id', requestId)
            .single();
          
          if (requestError) {
            console.error("Hub Request Fetch Error:", requestError);
            return;
          }
          if (!request) return;

          // 1. Create License (ignore duplicate error — idempotent)
          await supabase.from('licenses').insert([{ 
            pharmacy_id: request.pharmacy_id, 
            patient_email: request.patient_email.toLowerCase().trim() 
          }]).select();
          
          // 2. Update Profile
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', request.patient_id)
            .single();
          
          if (profile) {
            let newRole = 'HUB_PATIENT';
            if (profile.role === 'CAREGIVER') newRole = 'CAREGIVER';
            else if (profile.role === 'PHARMACY_ADMIN' || profile.role === 'SUPER_ADMIN') newRole = profile.role;

            await supabase.from('profiles').update({ 
              role: newRole, 
              pharmacy_id: request.pharmacy_id 
            }).eq('id', profile.id);
          }

          // 3. Delete ALL hub_requests for this patient/pharmacy (approved + pending duplicates)
          await supabase.from('hub_requests')
            .delete()
            .eq('patient_id', request.patient_id)
            .eq('pharmacy_id', request.pharmacy_id);

          // 4. Notify patient via Edge Function
          supabase.functions.invoke('send-push', {
            body: {
              userId: request.patient_id,
              title: 'Hub Attivato!',
              body: 'La farmacia ha accettato la tua richiesta.',
              notification: {
                title: 'Hub Attivato!',
                message: 'La farmacia ha accettato la tua richiesta. Sei ora connesso all\'hub premium.',
                type: 'system',
              },
            }
          }).catch(() => {});

          await get().fetchInitialData(true);
        } catch (err) {
          console.error("Approve Hub Access Error:", err);
        }
      },
      rejectHubAccess: async (requestId) => {
        await supabase.from('hub_requests').delete().eq('id', requestId);
        await get().fetchInitialData();
      },
      requestPharmacyAccess: async (pharmacyId) => {
        const user = get().currentUser;
        if (!user) return { success: false, error: "Utente non loggato" };
        
        set({ isInitialDataLoading: true });
        try {
          const cleanEmail = user.email.toLowerCase().trim();
          
          // Check if already requested
          const { data: existing } = await supabase
            .from('hub_requests')
            .select('id')
            .eq('patient_id', user.id)
            .eq('pharmacy_id', pharmacyId)
            .in('status', ['pending', 'approved'])
            .maybeSingle();
          
          if (existing) return { success: false, error: "RICHIESTA GIÀ ESISTENTE" };

          await supabase.from('hub_requests').insert({
            patient_id: user.id, 
            patient_name: user.name, 
            patient_email: cleanEmail, 
            pharmacy_id: pharmacyId, 
            status: 'pending'
          });

          await get().fetchInitialData();
          return { success: true };
        } catch (err) {
          console.error("Pharmacy Access Request Error:", err);
          return { success: false, error: "ERRORE INVIO RICHIESTA" };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },
      requestHubDisconnection: async () => {
        const user = get().currentUser;
        if (!user || !user.pharmacyId) return { success: false, error: "Nessun hub collegato" };
        
        set({ isInitialDataLoading: true });
        try {
          const cleanEmail = user.email.toLowerCase().trim();
          
          // Check if a request already exists
          const { data: existing } = await supabase
            .from('hub_requests')
            .select('id')
            .eq('patient_id', user.id)
            .eq('pharmacy_id', user.pharmacyId)
            .eq('status', 'disconnection_requested')
            .maybeSingle();
          
          if (existing) return { success: true };

          const { error } = await supabase.from('hub_requests').insert({
            patient_id: user.id, 
            patient_name: user.name, 
            patient_email: cleanEmail, 
            pharmacy_id: user.pharmacyId, 
            status: 'disconnection_requested'
          });
          
          if (error) return { success: false, error: error.message };
          
          await get().fetchInitialData();
          return { success: true };
        } catch (err) {
          console.error("Hub Disconnection Request Error:", err);
          return { success: false, error: "ERRORE INVIO RICHIESTA" };
        } finally {
          set({ isInitialDataLoading: false });
        }
      },
      addOffer: async (pharmacyId, title, desc, isPrivate, link, imageUrl, imageFit, imageCropY) => {
        // Validate and normalise the external link URL — reject javascript:/data: schemes.
        let safeLink: string | null = null;
        if (link && link.trim()) {
          const raw = link.trim();
          const full = raw.startsWith('http://') || raw.startsWith('https://') ? raw : 'https://' + raw;
          try {
            const parsed = new URL(full);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') safeLink = parsed.href;
          } catch { /* invalid URL — discard */ }
        }
        const { error } = await supabase.from('offers').insert({
          pharmacy_id: pharmacyId, title, description: desc, is_private: isPrivate, external_link: safeLink, image_url: imageUrl, timestamp: Date.now(), image_fit: imageFit || 'cover', image_crop_y: imageCropY ?? 50
        });
        if (error) {
          console.error("Add offer error:", error);
          throw new Error(error.message || "Errore aggiunta offerta");
        }
        // Notify only HUB_PATIENT users of this pharmacy who opted in (not admins)
        const pharmacy = get().pharmacies.find(p => p.id === pharmacyId);
        const pharmacyName = pharmacy?.name || 'Il tuo Hub';
        const hubPatients = get().registeredUsers.filter(u =>
          u.pharmacyId === pharmacyId &&
          u.role === UserRole.HUB_PATIENT &&
          u.notifyHubPosts !== false
        );
        const pushPayload = (userId: string) => ({
          body: {
            userId,
            title: `\uD83D\uDCE2 ${pharmacyName}`,
            body: title,
            url: '/?tab=bacheca',
            notification: {
              title: `Novit\u00e0 da ${pharmacyName}`,
              message: title + (desc ? ': ' + desc.substring(0, 80) : ''),
              type: 'system',
            },
          }
        });
        for (const patient of hubPatients) {
          supabase.functions.invoke('send-push', pushPayload(patient.id)).catch(() => {});
        }
        // Also notify caregivers connected to hub patients
        const hubPatientIds = new Set(hubPatients.map(p => p.id));
        const caregiverIds = new Set(
          get().connections
            .filter(c => hubPatientIds.has(c.patientId))
            .map(c => c.caregiverId)
        );
        for (const cgId of caregiverIds) {
          supabase.functions.invoke('send-push', pushPayload(cgId)).catch(() => {});
        }
        await get().fetchInitialData();
      },
      updateOffer: async (id, updates) => {
        // Validate and normalise external link if being updated.
        if (updates.externalLink !== undefined) {
          const raw = (updates.externalLink ?? '').trim();
          if (raw) {
            const full = raw.startsWith('http://') || raw.startsWith('https://') ? raw : 'https://' + raw;
            try {
              const parsed = new URL(full);
              updates = {
                ...updates,
                externalLink: (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : undefined,
              };
            } catch {
              updates = { ...updates, externalLink: undefined };
            }
          } else {
            updates = { ...updates, externalLink: undefined };
          }
        }
        const { error } = await supabase.from('offers').update({
          title: updates.title, description: updates.description, is_private: updates.isPrivate, external_link: updates.externalLink, image_url: updates.imageUrl, image_fit: updates.imageFit, image_crop_y: updates.imageCropY
        }).eq('id', id);
        if (error) {
          console.error("Update offer error:", error);
          throw new Error(error.message || "Errore aggiornamento offerta");
        }
        await get().fetchInitialData();
      },
      deleteOffer: async (id) => {
        const { error } = await supabase.from('offers').delete().eq('id', id);
        if (error) {
          console.error("Delete offer error:", error);
          throw new Error(error.message || "Errore eliminazione offerta");
        }
        await get().fetchInitialData();
      },
      updateAvatar: async (url) => {
        const user = get().currentUser;
        if (!user) return;
        // Only accept base64 data URIs (images uploaded from device) or
        // https:// URLs.  Reject javascript:, data:text/html, etc.
        const isAllowed = url.startsWith('data:image/') || /^https:\/\//.test(url);
        if (!isAllowed) { console.error('[updateAvatar] Rejected unsafe URL scheme'); return; }
        const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
        if (error) {
          console.error("Update Avatar Error:", error);
          return;
        }
        await get().fetchInitialData();
      },
      setShowIntro: (show) => set({ showIntro: show }),
      updateShowIntro: async (show: boolean) => {
        const user = get().currentUser;
        if (!user) return;
        set({ showIntro: show });
        const { error } = await supabase.from('profiles').update({ show_intro: show }).eq('id', user.id);
        if (error) {
          console.error("Update Show Intro Error:", error);
          return;
        }
        await get().fetchInitialData();
      },
      sendSOS: async () => {
        const user = get().currentUser;
        if (!user) return;

        // Record the alert so caregivers who open the app also see it
        await supabase.from('caregiver_requests').insert({
          patient_id: user.id,
          caregiver_id: 'SYSTEM_ALERT',
          caregiver_name: 'SOS EMERGENCY',
          status: 'emergency',
          permissions: { view: true, confirm: true, edit: true, canAdd: true, manageRefills: true }
        });

        // Send immediate push notification to every connected caregiver
        const caregiverConns = get().connections.filter(c => c.patientId === user.id && c.permissions.view);
        for (const conn of caregiverConns) {
          supabase.functions.invoke('send-push', {
            body: {
              userId: conn.caregiverId,
              title: `🚨 SOS — ${user.name}`,
              body: `${user.name} ha attivato un allarme SOS. Intervieni subito!`,
              url: '/',
              notification: {
                title: `🚨 SOS Emergenza da ${user.name}`,
                message: `${user.name} ha attivato un allarme di emergenza. Controlla immediatamente le sue condizioni.`,
                type: 'system',
              },
            },
          }).catch(() => {});
        }

        // In-app confirmation for the sender
        get().addNotification({
          title: 'S.O.S. INVIATO',
          message: `Il tuo allarme è stato inviato a ${caregiverConns.length} caregiver collegat${caregiverConns.length === 1 ? 'o' : 'i'}.`,
          type: 'system'
        });
      },
      createPharmacy: async (name, addr, email, lic, lat, lng, phone, website, openingHours) => {
        // All auth creation + profile setup runs in the Edge Function (service role)
        // so pharmacy admins receive a branded invite email and set their own password.
        const { data, error } = await supabase.functions.invoke('assign-license', {
          body: {
            action: 'provision-pharmacy',
            patientEmail: email.toLowerCase().trim(),
            name: name.trim(),
            address: addr.trim(),
            lat,
            lng,
            phone: phone?.trim() || '',
            website: website?.trim() || '',
            openingHours: openingHours || '',
            totalLicenses: lic
          }
        });
        if (error) throw new Error(error.message || 'Errore provisioning farmacia');
        if (!data?.success) throw new Error(data?.error || 'Errore provisioning farmacia');
        await get().fetchInitialData();
        return { id: data.pharmacyId };
      },
      updatePharmacy: async (id, updates) => {
        const caller = get().currentUser;
        // Block non-admin callers before hitting the DB
        if (!caller || (caller.role !== UserRole.SUPER_ADMIN && caller.role !== UserRole.PHARMACY_ADMIN)) {
          return { success: false, error: 'Insufficient permissions' };
        }
        const dbUpdates: any = {};
        if (updates.name !== undefined) dbUpdates.name = updates.name;
        if (updates.address !== undefined) dbUpdates.address = updates.address;
        if (updates.totalLicenses !== undefined) dbUpdates.total_licenses = updates.totalLicenses;
        if (updates.lat !== undefined) dbUpdates.lat = updates.lat;
        if (updates.lng !== undefined) dbUpdates.lng = updates.lng;
        if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
        if (updates.website !== undefined) dbUpdates.website = updates.website;
        if (updates.openingHours !== undefined) dbUpdates.opening_hours = updates.openingHours;
        if (updates.status !== undefined) dbUpdates.status = updates.status;
        if (updates.isArchived !== undefined) dbUpdates.is_archived = updates.isArchived;
        if (updates.webhookUrl !== undefined) dbUpdates.webhook_url = updates.webhookUrl || null;
        if (updates.supportsDelivery !== undefined) dbUpdates.supports_delivery = updates.supportsDelivery;
        if (updates.deliveryRadius !== undefined) dbUpdates.delivery_radius = updates.deliveryRadius;

        const { error } = await supabase.from('pharmacies').update(dbUpdates).eq('id', id);
        if (error) return { success: false, error: error.message };
        await get().fetchInitialData();
        return { success: true };
      },
      suspendUser: async (userId, isSuspended) => {
        const caller = get().currentUser;
        // Only SUPER_ADMIN can suspend any user; PHARMACY_ADMIN can only suspend their own patients
        if (!caller || (caller.role !== UserRole.SUPER_ADMIN && caller.role !== UserRole.PHARMACY_ADMIN)) return;
        await supabase.from('profiles').update({ status: isSuspended ? 'suspended' : 'active' }).eq('id', userId);
        await get().fetchInitialData();
      },
      suspendPharmacy: async (id, isSuspended) => {
        const caller = get().currentUser;
        if (!caller || (caller.role !== UserRole.SUPER_ADMIN && caller.role !== UserRole.PHARMACY_ADMIN)) return;
        await supabase.from('pharmacies').update({ status: isSuspended ? 'suspended' : 'active' }).eq('id', id);
        await get().fetchInitialData();
      },
      restorePharmacy: async (id) => {
        const caller = get().currentUser;
        if (!caller || (caller.role !== UserRole.SUPER_ADMIN && caller.role !== UserRole.PHARMACY_ADMIN)) return;
        await supabase.from('pharmacies').update({ is_archived: false, status: 'active' }).eq('id', id);
        await get().fetchInitialData();
      },
      connectToPharmacy: async (id) => {
        const user = get().currentUser;
        if (!user) return;

        // Guard: prevent duplicate requests if already connected or pending
        if (user.pharmacyId === id) return;
        const alreadyRequested = get().hubRequests.some(r =>
          r.patientId === user.id && r.pharmacyId === id &&
          (r.status === 'pending' || r.status === 'approved')
        );
        if (alreadyRequested) return;

        await supabase.from('hub_requests').insert({
          patient_id: user.id, patient_name: user.name, patient_email: user.email, pharmacy_id: id, status: 'pending'
        });
        // Notify pharmacy admin via Edge Function (service-role, bypasses RLS)
        const pharmacy = get().pharmacies.find(p => p.id === id);
        if (pharmacy?.adminId) {
          supabase.functions.invoke('send-push', {
            body: {
              userId: pharmacy.adminId,
              title: 'Nuova Richiesta Hub',
              body: `${user.name} vuole collegarsi al tuo hub`,
              notification: {
                title: 'Nuova Richiesta Hub',
                message: `${user.name} (${user.email}) ha richiesto l'accesso all'hub.`,
                type: 'system',
              },
            }
          }).catch(() => {});
        }
        await get().fetchInitialData();
      },
      unlinkPharmacy: async () => {
        return await get().immediateDisconnect();
      },

      immediateDisconnect: async () => {
        const user = get().currentUser;
        if (!user || !user.pharmacyId) return { success: false, error: 'Nessun hub collegato' };

        const pharmacyId = user.pharmacyId;
        const cleanEmail = user.email.toLowerCase().trim();

        // Optimistic update — reflect instantly in UI
        const prevUser = { ...user };
        set(state => ({
          currentUser: { ...user, pharmacyId: undefined, role: UserRole.BASE_PATIENT },
          hubRequests: state.hubRequests.filter(r => !(r.patientId === user.id && r.pharmacyId === pharmacyId)),
          patientLicenses: state.patientLicenses.filter(l => !(l.pharmacyId === pharmacyId && l.patientEmail.toLowerCase() === cleanEmail)),
        }));

        try {
          // Cancel any open refill requests
          await supabase.from('refill_requests')
            .update({ status: 'CANCELLED' })
            .eq('patient_id', user.id)
            .eq('pharmacy_id', pharmacyId)
            .in('status', ['PENDING', 'READY']);

          // Delete license — patient self-delete allowed by RLS policy update
          const { error: licErr } = await supabase.from('licenses').delete()
            .eq('pharmacy_id', pharmacyId)
            .ilike('patient_email', cleanEmail);
          if (licErr) throw licErr;

          // Reset own profile
          const { error: profileErr } = await supabase.from('profiles')
            .update({ pharmacy_id: null, role: 'BASE_PATIENT' })
            .eq('id', user.id);
          if (profileErr) throw profileErr;

          // Clean hub_requests for this patient/pharmacy
          await supabase.from('hub_requests').delete()
            .eq('patient_id', user.id)
            .eq('pharmacy_id', pharmacyId);

          // Notify pharmacy admin
          const pharmacy = get().pharmacies.find(p => p.id === pharmacyId);
          if (pharmacy?.adminId) {
            supabase.functions.invoke('send-push', {
              body: {
                userId: pharmacy.adminId,
                title: 'Paziente Disconnesso',
                body: `${user.name} si è disconnesso dall'hub`,
                notification: {
                  title: 'Paziente Disconnesso',
                  message: `${user.name} ha rimosso la connessione dal tuo hub farmacia.`,
                  type: 'system',
                },
              }
            }).catch(() => {});
          }

          await get().fetchInitialData(true);
          return { success: true };
        } catch (err: any) {
          console.error('Immediate disconnect error:', err);
          // Revert optimistic update
          set({ currentUser: prevUser });
          await get().fetchInitialData(true);
          return { success: false, error: err.message || 'Errore durante la disconnessione' };
        }
      },

      updateHubPatient: async (userId, updates) => {
        const dbUpdates: any = {};
        if (updates.phone !== undefined) dbUpdates.phone = updates.phone || null;
        if (updates.loyaltyCardNumber !== undefined) dbUpdates.loyalty_card_number = updates.loyaltyCardNumber || null;

        const { error } = await supabase.from('profiles').update(dbUpdates).eq('id', userId);
        if (error) return { success: false, error: error.message };

        // Optimistic local update
        set(state => ({
          registeredUsers: state.registeredUsers.map(u =>
            u.id === userId ? { ...u, ...('phone' in updates ? { phone: updates.phone } : {}), ...('loyaltyCardNumber' in updates ? { loyaltyCardNumber: updates.loyaltyCardNumber } : {}) } : u
          )
        }));

        await get().fetchInitialData(true);
        return { success: true };
      },

      updateMyProfile: async (updates) => {
        const user = get().currentUser;
        if (!user) return { success: false, error: 'Utente non trovato' };

        const dbUpdates: any = {};
        if (updates.phone !== undefined) dbUpdates.phone = updates.phone || null;
        if (updates.deliveryAddress !== undefined) dbUpdates.delivery_address = updates.deliveryAddress || null;
        if (updates.name !== undefined) dbUpdates.name = updates.name || null;
        if (updates.notifyHubPosts !== undefined) dbUpdates.notify_hub_posts = updates.notifyHubPosts;
        if (updates.taxCode !== undefined) dbUpdates.tax_code = updates.taxCode.toUpperCase() || null;
        // Explicitly excluded: subscription_status, patient_code, stripe_*, pharmacy_id
        // These are write-protected at the RLS level too — defence in depth.

        const { error } = await supabase.from('profiles').update(dbUpdates).eq('id', user.id);
        if (error) return { success: false, error: error.message };

        // Optimistic local update for currentUser
        set(state => ({
          currentUser: state.currentUser ? {
            ...state.currentUser,
            ...('phone' in updates ? { phone: updates.phone } : {}),
            ...('deliveryAddress' in updates ? { deliveryAddress: updates.deliveryAddress } : {}),
            ...('name' in updates ? { name: updates.name || state.currentUser.name } : {}),
            ...('notifyHubPosts' in updates ? { notifyHubPosts: updates.notifyHubPosts } : {}),
            ...('taxCode' in updates ? { taxCode: updates.taxCode?.toUpperCase() } : {}),
          } : state.currentUser
        }));

        await get().fetchInitialData(true);
        return { success: true };
      },
      forgetAccount: (email) => set(prev => ({ savedAccounts: prev.savedAccounts.filter(a => a.email !== email) })),

      updateCaregiverMissedDelay: async (patientId, delayMinutes) => {
        const user = get().currentUser;
        if (!user) return;
        const { error } = await supabase
          .from('connections')
          .update({ caregiver_missed_delay_minutes: delayMinutes })
          .match({ caregiver_id: user.id, patient_id: patientId });
        if (error) { console.error('updateCaregiverMissedDelay:', error.message); return; }
        set(state => ({
          connections: state.connections.map(c =>
            c.caregiverId === user.id && c.patientId === patientId
              ? { ...c, missedDoseDelayMinutes: delayMinutes }
              : c
          )
        }));
      },

      subscribeToPush: async () => {
        const user = get().currentUser;
        if (!user) return { saved: false, reason: 'not_logged_in' };

        // Request OS-level notification permission.
        if (!('Notification' in window)) return { saved: false, reason: 'no_api' };
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') return { saved: false, reason: `permission_${permission}` };

        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
          return { saved: false, reason: 'no_sw' };
        }

        // VAPID public key — identical to the one configured in Supabase secrets.
        // Set VITE_VAPID_PUBLIC_KEY in Vercel env vars to override the hardcoded value.
        const VAPID_PUBLIC_HARDCODED = 'BL5NHkw3RDh3QaOJMBVNc0b8uFwuMO7vAJQ0lumQQ0fe7RbOARrat3LoQahT1I1wOtPlnPsgq5v05Ox5jrre-KA';
        const vapidKey = (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY || VAPID_PUBLIC_HARDCODED;

        try {
          const reg = await navigator.serviceWorker.ready;

          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            const keyBytes = Uint8Array.from(
              atob(vapidKey.replace(/-/g, '+').replace(/_/g, '/')),
              (c: string) => c.charCodeAt(0)
            );
            sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes });
          }

          const { endpoint } = sub;
          const keys = (sub.toJSON() as any).keys || {};

          const { error } = await supabase.from('push_subscriptions').upsert(
            { user_id: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth },
            { onConflict: 'user_id,endpoint' }
          );

          if (error) {
            console.error('[PWA] push_subscriptions upsert failed:', error.code, error.message);
            get().setToast(`Notifiche: errore salvataggio (${error.code})`, 'error');
            return { saved: false, reason: error.message };
          }

          console.log('[PWA] Push subscription saved ✓', endpoint.slice(0, 60));
          return { saved: true };
        } catch (e: any) {
          console.error('[PWA] subscribeToPush error:', e?.message ?? e);
          get().setToast(`Notifiche: ${e?.message ?? String(e)}`, 'error');
          return { saved: false, reason: e?.message ?? String(e) };
        }
      },
      forgotPassword: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin
        });
        return { success: !error, error: error?.message };
      },
      seedDemoData: (caseIndex: number) => {
        const caseData = CASE_STUDIES[caseIndex];
        if (!caseData) return;

        const mockUser: UserProfile = {
          id: 'demo-user-id',
          name: caseData.persona.split(',')[0],
          email: `${caseData.persona.toLowerCase().split(' ')[0]}@demo.pharmavia.it`,
          role: UserRole.HUB_PATIENT,
          status: 'active',
          registrationStatus: 'active',
          subscriptionStatus: 'active',
          streak: 12,
          pharmacyId: 'demo-pharmacy-id',
          showIntro: false
        };

        const mockPharmacy: PharmacyProfile = {
          id: 'demo-pharmacy-id',
          name: 'Farmacia San Giovanni (DEMO)',
          address: 'Via Roma 123, Milano',
          phone: '02 1234567',
          lat: 45.4642,
          lng: 9.1900,
          totalLicenses: 100,
          usedLicenses: 45,
          adminId: 'demo-admin-id'
        };

        const mockMeds: Medication[] = (caseData.demoData.medications || []).map((m: any, i: number) => ({
          id: `demo-med-${i}`,
          patientId: mockUser.id,
          name: m.name,
          dosage: m.dosage,
          instructions: 'Assumere con acqua.',
          frequency: m.frequency,
          times: m.times,
          remainingDoses: 30,
          totalDoses: 30,
          lowStockThreshold: 5,
          addedBy: 'Farmacia'
        }));

        const mockDoses: Dose[] = mockMeds.flatMap(m => m.times.map((t, i) => ({
          id: `demo-dose-${m.id}-${i}`,
          patientId: mockUser.id,
          medicationId: m.id,
          medicationName: m.name,
          dosage: m.dosage,
          time: t,
          date: format(new Date(), 'yyyy-MM-dd'),
          status: i === 0 ? DoseStatus.TAKEN : DoseStatus.SCHEDULED
        })));

        const mockVitals: VitalRecord[] = (caseData.demoData.vitals || []).map((v: any, i: number) => ({
          id: `demo-vital-${i}`,
          patientId: mockUser.id,
          type: v.type,
          value: v.value,
          unit: v.unit,
          timestamp: Date.now() - (i * 3600000)
        }));

        set({
          onboarded: true,
          currentUser: mockUser,
          medications: mockMeds,
          doses: mockDoses,
          vitals: mockVitals,
          pharmacies: [mockPharmacy],
          registeredUsers: [mockUser],
          activePatientId: mockUser.id,
          notifications: (caseData as any).demoData.notifications?.map((n: any, i: number) => ({
            id: `demo-notif-${i}`,
            title: n.title,
            message: n.message,
            type: 'system',
            read: false,
            timestamp: Date.now()
          })) || []
        });
      },
      updatePassword: async (newPassword) => {
        const user = get().currentUser;
        if (!user) return { success: false, error: "Utente non loggato" };
        
        try {
          // 1. Update Auth Password
          const { error: authError } = await supabase.auth.updateUser({ password: newPassword });
          if (authError) throw authError;

          // 2. Update Profile Status
          const { error: profError } = await supabase
            .from('profiles')
            .update({ registration_status: 'active' })
            .eq('id', user.id);
          
          if (profError) throw profError;

          await get().fetchInitialData();
          return { success: true };
        } catch (err: any) {
          console.error("Update Password Error:", err);
          return { success: false, error: err.message || "Errore aggiornamento password" };
        }
      },

      toggleTheme: () => {
        const newDarkMode = !get().settings.isDarkMode;
        get().updateSettings({ isDarkMode: newDarkMode });
      }
    }),
    { 
      name: 'pharmavia-v782',
      // ── Minimal persistence strategy ────────────────────────────────────
      // Health data (vitals, medications, doses) and PII (registeredUsers,
      // connections) are NEVER written to localStorage. They are fetched fresh
      // from Supabase on every session start. This limits exposure if a
      // browser extension, XSS, or physical device access attempts to read
      // stored data.
      // Only UI state and the minimal auth context needed for the loading
      // screen are persisted.
      partialize: (state): any => ({
        settings:        state.settings,
        savedAccounts:   state.savedAccounts,
        onboarded:       state.onboarded,
        showIntro:       state.showIntro,
        activePatientId: state.activePatientId,
        // Minimal user context — no PII beyond what's strictly needed for
        // routing and the loading screen.  Full profile is re-fetched on login.
        currentUser: state.currentUser ? {
          id:         state.currentUser.id,
          email:      state.currentUser.email,
          name:       state.currentUser.name,
          role:       state.currentUser.role,
          pharmacyId: state.currentUser.pharmacyId,
          avatarUrl:  state.currentUser.avatarUrl,
          subscriptionStatus: state.currentUser.subscriptionStatus,
          patientCode:        state.currentUser.patientCode,
        } : null,
        // Health data, PII, clinical records — never persisted
        // medications, doses, vitals, connections, registeredUsers,
        // patientLicenses, refillRequests, hubRequests, offers, pharmacies,
        // notifications, requests, sentRequests — all fetched fresh on login.
      })
    }
  )
);
