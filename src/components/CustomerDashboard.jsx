import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  Play,
  Square,
  RefreshCw,
  QrCode,
  Smartphone,
  Terminal,
  LogOut,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Wifi,
  WifiOff,
  Clock,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  getCustomerTenants,
  getCustomerTenant,
  getCustomerBotLogs,
  getCustomerBotPairing,
  startCustomerBot,
  stopCustomerBot,
  reauthCustomerBot,
  requestCustomerPairingCode,
  subscribeToPairingEvents,
  getSystemFeatures,
  logoutCustomer,
} from '../services/api';
import styles from '../styles/CustomerDashboard.module.css';

function CustomerDashboard({ user, initialTenants = [], onBackToLanding, onLogout }) {
  const [tenants, setTenants] = useState(initialTenants);
  const [selectedTenantId, setSelectedTenantId] = useState(
    initialTenants.length > 0 ? initialTenants[0].id : null
  );
  const [tenantData, setTenantData] = useState(
    initialTenants.length > 0 ? initialTenants[0] : null
  );
  const [pairingData, setPairingData] = useState(null);
  const [systemFeatures, setSystemFeatures] = useState(null);
  const [showFeaturesDrawer, setShowFeaturesDrawer] = useState(false);
  const [logs, setLogs] = useState([]);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [activeTab, setActiveTab] = useState('code'); // 'code' | 'qr'
  const [actionLoading, setActionLoading] = useState(false);
  const [requestingCode, setRequestingCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [codeCountdown, setCodeCountdown] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const terminalRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const codeCountdownRef = useRef(0);
  const activeCodeRef = useRef('');

  useEffect(() => {
    codeCountdownRef.current = codeCountdown;
  }, [codeCountdown]);

  useEffect(() => {
    activeCodeRef.current = pairingData?.pairingCode || '';
  }, [pairingData?.pairingCode]);

  useEffect(() => {
    if (initialTenants.length > 0) {
      setTenants(initialTenants);
      if (!selectedTenantId) {
        setSelectedTenantId(initialTenants[0].id);
        setTenantData(initialTenants[0]);
      }
      return;
    }

    if (!selectedTenantId) {
      getCustomerTenants()
        .then((list) => {
          if (Array.isArray(list) && list.length > 0) {
            setTenants(list);
            setSelectedTenantId(list[0].id);
            setTenantData(list[0]);
          }
        })
        .catch((err) => setError(err.message || 'Gagal memuat daftar bot.'));
    }
  }, [initialTenants, selectedTenantId]);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  // Load system features info once on mount
  useEffect(() => {
    getSystemFeatures()
      .then((data) => setSystemFeatures(data))
      .catch((err) => console.warn('[Features] Could not load system features:', err.message));
  }, []);

  const remainingSecondsFromExpiry = (expiresAt, fallback = 120) => {
    if (!expiresAt) return fallback;
    const diff = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000);
    return Number.isFinite(diff) ? Math.max(0, diff) : fallback;
  };

  // Start countdown timer for pairing code expiry
  const startCountdown = (seconds = 120) => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    const initialSeconds = Math.max(0, Math.floor(seconds));
    codeCountdownRef.current = initialSeconds;
    setCodeCountdown(initialSeconds);
    if (initialSeconds <= 0) return;
    countdownTimerRef.current = setInterval(() => {
      setCodeCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownTimerRef.current);
          codeCountdownRef.current = 0;
          return 0;
        }
        codeCountdownRef.current = prev - 1;
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Fetch full details of the active tenant
  const loadTenantDetails = async (tenantId) => {
    if (!tenantId) return;
    try {
      const data = await getCustomerTenant(tenantId);
      setTenantData(data);

      const logsData = await getCustomerBotLogs(tenantId, 60).catch(() => ({ logs: [] }));
      setLogs(logsData.logs || []);

      const pairing = await getCustomerBotPairing(tenantId).catch(() => null);
      if (pairing) {
        setPairingData((prev) => {
          const shouldPreserveCode = Boolean(
            prev?.pairingCode &&
            codeCountdownRef.current > 0 &&
            !pairing.pairingCode &&
            pairing.status !== 'connected' &&
            pairing.status !== 'reauth_required' &&
            pairing.status !== 'disconnected'
          );
          return {
            ...(prev || {}),
            ...pairing,
            pairingCode: shouldPreserveCode ? prev.pairingCode : pairing.pairingCode,
          };
        });

        if (pairing.pairingCode && activeCodeRef.current !== pairing.pairingCode) {
          startCountdown(remainingSecondsFromExpiry(pairing.expiresAt, 120));
        } else if (pairing.status === 'connected' || pairing.status === 'disconnected' || pairing.status === 'reauth_required') {
          if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
          codeCountdownRef.current = 0;
          setCodeCountdown(0);
        }
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat status bot.');
    }
  };

  useEffect(() => {
    if (selectedTenantId) {
      loadTenantDetails(selectedTenantId);
    }
  }, [selectedTenantId]);

  // Periodic status and logs polling
  useEffect(() => {
    if (!selectedTenantId) return;
    const interval = setInterval(() => {
      loadTenantDetails(selectedTenantId);
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedTenantId]);

  // Real-time SSE stream for pairing events
  useEffect(() => {
    if (!selectedTenantId) return;
    const unsubscribe = subscribeToPairingEvents(
      selectedTenantId,
      (evt) => {
        const payload = evt?.data || evt;
        if (!payload) return;

        setPairingData((prev) => {
          const shouldPreserveCode = Boolean(
            prev?.pairingCode &&
            codeCountdownRef.current > 0 &&
            !payload.pairingCode &&
            payload.status !== 'connected' &&
            payload.status !== 'reauth_required' &&
            payload.status !== 'disconnected'
          );

          return {
            ...(prev || {}),
            ...payload,
            pairingCode: shouldPreserveCode ? prev.pairingCode : payload.pairingCode,
          };
        });

        if (payload.pairingCode) {
          if (activeCodeRef.current !== payload.pairingCode) {
            startCountdown(remainingSecondsFromExpiry(payload.expiresAt, 120));
          }
          setMessage('Kode pairing berhasil dibuat. Silakan masukkan pada aplikasi WhatsApp Anda.');
          setError('');
          setRequestingCode(false);
        }

        if (payload.status === 'connected' || payload.state === 'open' || payload.connectionState === 'open') {
          setMessage('WhatsApp berhasil terhubung. Bot kini aktif merespons pesan.');
          setError('');
          codeCountdownRef.current = 0;
          setCodeCountdown(0);
          setRequestingCode(false);
          if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
        }

        if (payload.status === 'reauth_required' || payload.reason === 'logged_out' || payload.statusCode === 401) {
          setError('Sesi WhatsApp telah keluar (unlinked) dari HP. Klik tombol "Mulai Login Ulang" untuk menautkan ulang.');
          setRequestingCode(false);
        } else if (payload.status === 'error' && payload.error) {
          const errText = typeof payload.error === 'string' ? payload.error : payload.error.message || 'Terjadi gangguan koneksi.';
          setError(`Koneksi WhatsApp: ${errText}`);
          setRequestingCode(false);
        }
      },
      (err) => {
        console.warn('[PairingStream] SSE stream issue:', err.message);
      }
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [selectedTenantId]);

  const handleStart = async () => {
    if (!selectedTenantId) return;
    setActionLoading(true);
    setError('');
    setMessage('');
    try {
      const status = await startCustomerBot(selectedTenantId);
      setTenantData((prev) => ({ ...prev, ...status }));
      setMessage('✅ Bot berhasil dinyalakan. Menyiapkan socket WhatsApp...');
      await loadTenantDetails(selectedTenantId);
    } catch (err) {
      setError(err.message || 'Gagal menyalakan bot.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStop = async () => {
    if (!selectedTenantId) return;
    setActionLoading(true);
    setError('');
    setMessage('');
    try {
      const status = await stopCustomerBot(selectedTenantId);
      setTenantData((prev) => ({ ...prev, ...status }));
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      codeCountdownRef.current = 0;
      setCodeCountdown(0);
      setPairingData((prev) => (prev ? { ...prev, status: 'disconnected', connectionState: 'close', qr: null, qrSvg: null, pairingCode: null } : null));
      setMessage('Bot berhasil dihentikan.');
      await loadTenantDetails(selectedTenantId);
    } catch (err) {
      setError(err.message || 'Gagal menghentikan bot.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReauth = async () => {
    if (!selectedTenantId) return;
    setActionLoading(true);
    setError('');
    setMessage('🔄 Mengamankan backup sesi lama dan memulai proses pairing baru...');
    try {
      const response = await reauthCustomerBot(selectedTenantId);
      const state = response?.pairing || response;
      setPairingData(state);
      setMessage('✅ Sesi baru siap. Silakan tautkan perangkat Anda menggunakan Kode Pairing atau Scan QR.');
      await loadTenantDetails(selectedTenantId);
    } catch (err) {
      setError(err.message || 'Gagal memulai proses login ulang.');
    } finally {
      setActionLoading(false);
    }
  };

  const normalizePhoneNumber = (raw) => {
    let cleaned = raw.replace(/\D/g, '');
    if (cleaned.startsWith('0')) {
      cleaned = '62' + cleaned.slice(1);
    } else if (cleaned.startsWith('8') && cleaned.length >= 8 && cleaned.length <= 13) {
      cleaned = '62' + cleaned;
    }
    return cleaned;
  };

  const handleRequestPairing = async (e) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(phoneNumber);

    if (!selectedTenantId) {
      setError('Pilih bot terlebih dahulu.');
      return;
    }

    if (!normalized || normalized.length < 8 || normalized.length > 16) {
      setError('Nomor WhatsApp tidak valid. Masukkan 8-16 digit angka (contoh: 08123456789 atau 628123456789).');
      return;
    }

    if (!isRunning) {
      setError('Nyalakan bot terlebih dahulu sebelum meminta kode pairing.');
      return;
    }

    setRequestingCode(true);
    setError('');
    setMessage('⏳ Sedang meminta kode pairing ke WhatsApp server...');

    try {
      const response = await requestCustomerPairingCode(selectedTenantId, normalized);
      const state = response?.pairing || response;
      setPairingData((prev) => ({ ...(prev || {}), ...state }));

      if (state?.pairingCode) {
        startCountdown(remainingSecondsFromExpiry(state.expiresAt, 120));
        setMessage('Kode pairing berhasil dibuat. Masukkan kode pada aplikasi WhatsApp Anda.');
        setError('');
      } else if (state?.status === 'error' && state?.error) {
        setMessage('');
        setError(state.error);
      } else {
        setMessage('Sedang menunggu respons server WhatsApp. Mohon tunggu beberapa detik.');
      }
    } catch (err) {
      const errMsg = err.message || '';
      if (errMsg.includes('Connection Closed') || errMsg.includes('428')) {
        setError('Koneksi WhatsApp worker sedang bersiap. Tunggu 5-10 detik lalu klik Minta Kode lagi.');
      } else if (errMsg.includes('401') || errMsg.includes('logged_out') || errMsg.includes('reauth')) {
        setError('Sesi WhatsApp lama tidak valid. Klik tombol "Mulai Login Ulang" untuk mereset.');
      } else {
        setError(errMsg || 'Gagal meminta kode pairing. Pastikan bot sedang berjalan aktif.');
      }
    } finally {
      setRequestingCode(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pairingData?.pairingCode) return;
    try {
      const cleanCode = pairingData.pairingCode.replace(/\s+/g, '');
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleLogout = async () => {
    if (onLogout) {
      await onLogout();
    } else {
      await logoutCustomer();
    }
  };

  // State calculations based on explicit state machine
  const state = tenantData?.state || 'STOPPED';
  const isRunning = state === 'RUNNING';
  const isStarting = state === 'STARTING' || state === 'RESTARTING';
  const isConnected = pairingData?.status === 'connected' || pairingData?.connectionState === 'open';
  const isReauthRequired =
    pairingData?.status === 'reauth_required' ||
    pairingData?.reason === 'logged_out' ||
    pairingData?.statusCode === 401;
  const isCodeReady = Boolean(pairingData?.pairingCode && codeCountdown > 0);
  const isCodeExpired = Boolean(pairingData?.pairingCode && codeCountdown === 0);
  const isWaitingCode = requestingCode || pairingData?.status === 'waiting_for_pairing_code';
  const isWaitingScan = pairingData?.status === 'waiting_for_scan' || Boolean(pairingData?.qrSvg && !isCodeReady);

  // Format pairing code nicely: "ABCD - 1234"
  const formattedPairingCode = pairingData?.pairingCode
    ? pairingData.pairingCode.includes('-')
      ? pairingData.pairingCode
      : pairingData.pairingCode.length === 8
      ? `${pairingData.pairingCode.slice(0, 4)} - ${pairingData.pairingCode.slice(4)}`
      : pairingData.pairingCode
    : '';

  return (
    <div className={styles.dashboard}>
      {/* Top Bar Navigation */}
      <header className={styles.topBar}>
        <div className={styles.userInfo}>
          <div className={styles.avatar}>
            {(user?.displayName || user?.username || 'U')[0].toUpperCase()}
          </div>
          <div>
            <div className={styles.userName}>{user?.displayName || user?.username}</div>
            <div className={styles.userHandle}>@{user?.username} • Customer Workspace</div>
          </div>
        </div>

        <div className={styles.topActions}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => loadTenantDetails(selectedTenantId)}
            title="Refresh status bot & logs"
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className={styles.btnSecondary}
            onClick={onBackToLanding}
            title="Kembali ke Landing Page"
          >
            <ArrowLeft size={15} />
            <span>Ke Beranda</span>
          </button>

          <button
            type="button"
            className={styles.btnLogout}
            onClick={handleLogout}
            title="Keluar dari sesi"
          >
            <LogOut size={15} />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Notifications / Alerts */}
      <AnimatePresence>
        {error && (
          <motion.div
            key="alert-error"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.alertError}
          >
            <AlertCircle size={20} className={styles.alertIcon} />
            <div className={styles.alertContent}>
              <strong>Perhatian:</strong> {error}
            </div>
            <button
              type="button"
              className={styles.alertClose}
              onClick={() => setError('')}
            >
              &times;
            </button>
          </motion.div>
        )}

        {message && (
          <motion.div
            key="alert-success"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.alertSuccess}
          >
            <CheckCircle2 size={20} className={styles.alertIcon} />
            <div className={styles.alertContent}>{message}</div>
            <button
              type="button"
              className={styles.alertClose}
              onClick={() => setMessage('')}
            >
              &times;
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Optional Features Banner */}
      {systemFeatures && (
        <section className={styles.featuresBanner}>
          <div className={styles.featuresBannerHeader} onClick={() => setShowFeaturesDrawer(!showFeaturesDrawer)}>
            <div className={styles.featuresBannerTitle}>
              <Sparkles size={18} className={styles.featuresIcon} />
              <span>Status Integrasi Layanan Tambahan</span>
              <span className={styles.featuresPill}>
                {systemFeatures.activeCount ?? systemFeatures.totalConfigured ?? 0} / {systemFeatures.totalFeatures} Terkonfigurasi
              </span>
            </div>
            <button
              type="button"
              className={styles.featuresToggleBtn}
              aria-label="Toggle details"
            >
              {showFeaturesDrawer ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </div>

          {showFeaturesDrawer && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={styles.featuresDrawer}
            >
              {systemFeatures.note && (
                <p className={styles.featuresNote}>
                  <Info size={14} style={{ display: 'inline', marginRight: 4 }} />
                  {systemFeatures.note}
                </p>
              )}
              <div className={styles.featuresGrid}>
                {(systemFeatures.items || systemFeatures.features || []).map((f) => {
                  const isEnabled = Boolean(f.enabled ?? f.configured);
                  return (
                    <div key={f.key} className={styles.featureItem}>
                      <div className={styles.featureItemHeader}>
                        <span className={styles.featureName}>{f.name}</span>
                        <span className={isEnabled ? styles.badgeActive : styles.badgeInactive}>
                          {isEnabled ? 'Aktif' : 'Opsional'}
                        </span>
                      </div>
                      <span className={styles.featureDesc}>{f.hint || f.description}</span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </section>
      )}

      <div className={styles.mainGrid}>
        {/* BOT STATUS & CONTROLS */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitle}>
              <Bot size={22} color="var(--accent)" />
              <span>Status Bot WhatsApp</span>
            </div>

            {/* Dynamic Status Badges according to Explicit State Machine */}
            {isConnected ? (
              <span className={styles.badgeSuccess}>
                <Wifi size={13} />
                TERHUBUNG (ONLINE)
              </span>
            ) : isReauthRequired ? (
              <span className={styles.badgeWarning}>
                <AlertTriangle size={13} />
                SESI PERLU LOGIN ULANG
              </span>
            ) : isWaitingCode ? (
              <span className={styles.badgeStarting}>
                <Loader2 size={13} className="animate-spin" />
                MEMINTA KODE WA...
              </span>
            ) : isCodeReady ? (
              <span className={styles.badgeStarting}>
                <Clock size={13} />
                KODE AKTIF ({codeCountdown}s)
              </span>
            ) : isWaitingScan ? (
              <span className={styles.badgeRunning}>
                <QrCode size={13} />
                QR SIAP DIPINDAI
              </span>
            ) : isRunning ? (
              <span className={styles.badgeRunning}>
                <span className={styles.pulseDot} />
                AKTIF (MENUNGGU WA)
              </span>
            ) : isStarting ? (
              <span className={styles.badgeStarting}>
                <Loader2 size={13} className="animate-spin" />
                MEMULAI ({state})
              </span>
            ) : (
              <span className={styles.badgeStopped}>
                <WifiOff size={13} />
                BERHENTI ({state})
              </span>
            )}
          </div>

          <div className={styles.botDetails}>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Nama Bot</span>
              <span className={styles.detailValue}>{tenantData?.name || 'My WhatsApp Bot'}</span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Tenant ID</span>
              <span className={styles.detailValueCode}>{tenantData?.id || selectedTenantId || '-'}</span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Paket Layanan</span>
              <span className={styles.detailValuePlan}>{tenantData?.plan || 'Standard'}</span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Status Worker PID</span>
              <span className={styles.detailValue}>
                {tenantData?.pid ? (
                  <span className={styles.pidActive}>PID {tenantData.pid}</span>
                ) : (
                  <span className={styles.pidInactive}>Tidak aktif</span>
                )}
              </span>
            </div>
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Terakhir Dinyalakan</span>
              <span className={styles.detailValue}>
                {tenantData?.lastStartedAt ? new Date(tenantData.lastStartedAt).toLocaleTimeString() : '-'}
              </span>
            </div>
          </div>

          {/* Action Button: Start, Stop, or Re-link */}
          <div className={styles.botControls}>
            {!isRunning && !isStarting ? (
              <button
                type="button"
                className={styles.btnStart}
                onClick={handleStart}
                disabled={actionLoading}
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
                <span>Nyalakan Bot</span>
              </button>
            ) : (
              <button
                type="button"
                className={styles.btnStop}
                onClick={handleStop}
                disabled={actionLoading}
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <Square size={18} />}
                <span>Hentikan Bot</span>
              </button>
            )}

            {isReauthRequired && (
              <button
                type="button"
                className={styles.btnRestart}
                onClick={handleReauth}
                disabled={actionLoading}
                title="Mulai sesi login baru dengan mengamankan backup sesi lama"
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
                <span>Mulai Login Ulang (Reset Sesi)</span>
              </button>
            )}
          </div>

          {isReauthRequired && (
            <div className={styles.loggedOutNotice}>
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              <div>
                <strong>Sesi WhatsApp Perlu Dihubungkan Ulang</strong>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', lineHeight: 1.4 }}>
                  Sesi WhatsApp telah keluar (unlinked) dari HP Anda. Klik tombol <strong>"Mulai Login Ulang"</strong> di atas untuk membuat sesi penautan baru yang aman.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* WHATSAPP PAIRING & CONNECTION SECTION */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={styles.cardTitle}>
              <Smartphone size={22} color="var(--accent)" />
              <span>Tautkan Perangkat WhatsApp</span>
            </div>

            {isConnected ? (
              <span className={styles.badgeSuccess}>
                <CheckCircle2 size={13} />
                SIAP DIGUNAKAN
              </span>
            ) : isReauthRequired ? (
              <span className={styles.badgeWarning}>
                <AlertTriangle size={13} />
                BUTUH RE-AUTH
              </span>
            ) : isWaitingCode ? (
              <span className={styles.badgeStarting}>
                <Loader2 size={13} className="animate-spin" />
                MEMINTA KODE...
              </span>
            ) : isCodeReady ? (
              <span className={styles.badgeStarting}>
                <Clock size={13} />
                KODE AKTIF ({codeCountdown}s)
              </span>
            ) : isWaitingScan ? (
              <span className={styles.badgeRunning}>
                <QrCode size={13} />
                SCAN AKTIF
              </span>
            ) : (
              <span className={styles.badgeStopped}>BELUM TERHUBUNG</span>
            )}
          </div>

          {/* Tabs: Pairing Code vs Scan QR */}
          <div className={styles.tabContainer}>
            <button
              type="button"
              className={`${styles.tabBtn} ${activeTab === 'code' ? styles.tabActive : ''}`}
              onClick={() => setActiveTab('code')}
            >
              <Smartphone size={16} />
              <span>Kode Pairing (Nomor HP)</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${activeTab === 'qr' ? styles.tabActive : ''}`}
              onClick={() => setActiveTab('qr')}
            >
              <QrCode size={16} />
              <span>Scan QR Code</span>
            </button>
          </div>

          <div className={styles.pairingSection}>
            {isConnected ? (
              <div className={styles.connectedBox}>
                <div className={styles.connectedHeader}>
                  <ShieldCheck size={28} color="#22c55e" />
                  <div>
                    <strong>WhatsApp Sudah Terhubung</strong>
                    <p>Sesi aktif tersimpan secara persisten. Jika bot dihentikan lalu dinyalakan lagi, koneksi akan pulih otomatis tanpa scan ulang.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.btnRestart}
                  onClick={handleReauth}
                  disabled={actionLoading}
                  title="Backup sesi saat ini lalu tautkan nomor WhatsApp lain"
                >
                  {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                  <span>Ganti Nomor / Reset Sesi</span>
                </button>
              </div>
            ) : (
            <>
            {activeTab === 'code' && (
              <div className={styles.tabContent}>
                <p className={styles.pairingSubtitle}>
                  Tautkan bot WhatsApp tanpa kamera menggunakan 8-digit kode pairing resmi WhatsApp.
                </p>

                <form onSubmit={handleRequestPairing} className={styles.pairingForm}>
                  <div className={styles.inputWrapper}>
                    <div className={styles.countryBadge}>+62</div>
                    <input
                      type="tel"
                      className={styles.phoneInputFormatted}
                      placeholder="8123456789 (atau 0812...)"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      disabled={isWaitingCode || !isRunning}
                    />
                  </div>

                  <button
                    type="submit"
                    className={styles.btnPair}
                    disabled={isWaitingCode || !isRunning || !phoneNumber.trim()}
                    title={!isRunning ? 'Nyalakan bot terlebih dahulu' : ''}
                  >
                    {isWaitingCode ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Meminta Kode...</span>
                      </>
                    ) : (
                      <>
                        <Smartphone size={16} />
                        <span>Minta Kode Pairing</span>
                      </>
                    )}
                  </button>
                </form>

                {!isRunning && (
                  <div className={styles.hintNotice}>
                    💡 <strong>Tips:</strong> Klik tombol <strong>"Nyalakan Bot"</strong> di samping sebelum meminta kode pairing.
                  </div>
                )}

                {isWaitingCode && (
                  <div className={styles.hintNotice} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', borderColor: 'rgba(56, 189, 248, 0.3)' }}>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Sedang menghubungi WhatsApp server untuk membuat kode pairing...</span>
                  </div>
                )}

                {/* Display Pairing Code when ready */}
                {isCodeReady && (
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className={styles.codeBox}
                  >
                    <div className={styles.codeBoxHeader}>
                      <span className={styles.codeBoxTitle}>KODE PAIRING WHATSAPP</span>
                      <span className={styles.codeCountdown}>
                        <Clock size={13} />
                        Kedaluwarsa dalam {codeCountdown} detik
                      </span>
                    </div>

                    <div className={styles.codeWrapper}>
                      <span className={styles.largeCode}>{formattedPairingCode}</span>
                      <button
                        type="button"
                        className={styles.btnCopy}
                        onClick={handleCopyCode}
                        title="Salin kode ke clipboard"
                      >
                        {copied ? <Check size={18} color="#22c55e" /> : <Copy size={18} />}
                        <span>{copied ? 'Tersalin!' : 'Salin Kode'}</span>
                      </button>
                    </div>

                    <div className={styles.instructionsList}>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>1</span>
                        <span>Buka WhatsApp di HP Anda &gt; menu titik tiga (⋮) atau Pengaturan.</span>
                      </div>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>2</span>
                        <span>Pilih <strong>Perangkat Tertaut</strong> &gt; ketuk <strong>Tautkan Perangkat</strong>.</span>
                      </div>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>3</span>
                        <span>Pilih opsi <strong>"Tautkan dengan nomor telepon saja"</strong> di bagian bawah.</span>
                      </div>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>4</span>
                        <span>Ketikkan 8 digit kode di atas pada aplikasi WhatsApp.</span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Expired State */}
                {isCodeExpired && (
                  <div className={styles.codeExpiredBox}>
                    <Clock size={20} color="#eab308" />
                    <div>
                      <strong>Kode pairing telah kedaluwarsa.</strong>
                      <p>Silakan klik tombol di bawah untuk membuat kode baru.</p>
                    </div>
                    <button
                      type="button"
                      className={styles.btnRetry}
                      onClick={handleRequestPairing}
                      disabled={isWaitingCode || !isRunning}
                    >
                      Minta Kode Baru
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: QR CODE */}
            {activeTab === 'qr' && (
              <div className={styles.tabContent}>
                <p className={styles.pairingSubtitle}>
                  Scan QR code di bawah langsung dari aplikasi WhatsApp di HP Anda.
                </p>

                {pairingData?.qrSvg ? (
                  <>
                    <div className={styles.qrContainer}>
                      <div
                        className={styles.qrSvgWrapper}
                        dangerouslySetInnerHTML={{ __html: pairingData.qrSvg }}
                      />
                      <div className={styles.qrStatusNotice}>
                        <span className={styles.pulseDotGreen} />
                        <span>QR Code Aktif • Scan sekarang</span>
                      </div>
                    </div>

                    <div className={styles.instructionsList}>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>1</span>
                        <span>Buka WhatsApp di HP &gt; Perangkat Tertaut &gt; Tautkan Perangkat.</span>
                      </div>
                      <div className={styles.instItem}>
                        <span className={styles.stepNum}>2</span>
                        <span>Arahkan kamera ke QR Code di atas hingga terhubung.</span>
                      </div>
                    </div>
                  </>
                ) : isRunning ? (
                  <div className={styles.qrPlaceholder}>
                    <Loader2 size={24} className="animate-spin" color="var(--accent)" />
                    <p>Menyiapkan QR Code dari WhatsApp socket...</p>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      Jika belum muncul, pastikan bot sedang online atau coba gunakan metode <strong>Kode Pairing (Nomor HP)</strong>.
                    </span>
                  </div>
                ) : (
                  <div className={styles.qrPlaceholder}>
                    <QrCode size={40} color="var(--text-secondary)" />
                    <p>Bot belum berjalan.</p>
                    <button
                      type="button"
                      className={styles.btnStart}
                      style={{ maxWidth: 220, margin: '0 auto' }}
                      onClick={handleStart}
                    >
                      <Play size={16} />
                      <span>Nyalakan Bot</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            </>
            )}
          </div>
        </section>

        {/* TERMINAL LOGS CONSOLE */}
        <section className={styles.terminalCard}>
          <div className={styles.terminalHeader}>
            <div className={styles.terminalTitle}>
              <Terminal size={18} />
              <span>LIVE LOG CONSOLE — {tenantData?.id || selectedTenantId}</span>
            </div>
            <div className={styles.terminalActions}>
              <button
                type="button"
                className={styles.btnTerminalAction}
                onClick={() => setLogs([])}
                title="Bersihkan tampilan log di layar"
              >
                Clear Screen
              </button>
              <button
                type="button"
                className={styles.btnTerminalAction}
                onClick={() => loadTenantDetails(selectedTenantId)}
                title="Muat ulang riwayat log dari server"
              >
                <RefreshCw size={13} />
                <span>Refresh Log</span>
              </button>
            </div>
          </div>

          <div className={styles.terminalBody} ref={terminalRef}>
            {logs.length === 0 ? (
              <div className={styles.logEmpty}>
                Belum ada catatan log. Nyalakan bot untuk memantau aktivitas proses dan Baileys secara real-time.
              </div>
            ) : (
              logs.map((log, idx) => {
                const text = typeof log === 'string' ? log : log.message || JSON.stringify(log);
                const time = log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : '';
                return (
                  <div key={idx} className={styles.logLine}>
                    {time && <span className={styles.logTimestamp}>[{time}]</span>}
                    <span className={styles.logMsg}>{text}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default CustomerDashboard;
