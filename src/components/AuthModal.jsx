import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, LogIn, UserPlus, AlertCircle, Loader2 } from 'lucide-react';
import { loginCustomer, registerCustomer } from '../services/api';
import styles from '../styles/AuthModal.module.css';

function AuthModal({ isOpen, initialMode = 'login', onClose, onSuccess }) {
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form states
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [botName, setBotName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTabChange = (newMode) => {
    setMode(newMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'login') {
        if (!usernameOrEmail.trim() || !password) {
          throw new Error('Harap isi username/email dan password.');
        }
        const data = await loginCustomer({
          usernameOrEmail: usernameOrEmail.trim(),
          password,
        });
        if (onSuccess) onSuccess(data.user, data.tenants);
      } else {
        if (!username.trim() || !email.trim() || !password) {
          throw new Error('Harap lengkapi semua field wajib.');
        }
        if (password.length < 6) {
          throw new Error('Password minimal 6 karakter.');
        }
        const data = await registerCustomer({
          username: username.trim(),
          email: email.trim(),
          password,
          displayName: displayName.trim() || username.trim(),
          botName: botName.trim() || undefined,
        });
        if (onSuccess) onSuccess(data.user, [data.tenant]);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat memproses permintaan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className={styles.overlay} onClick={onClose}>
        <motion.div
          className={styles.modal}
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
        >
          {/* Header */}
          <div className={styles.header}>
            <div className={styles.title}>
              {mode === 'login' ? (
                <>
                  <LogIn size={20} color="var(--accent)" />
                  <span>Masuk ke Customer Dashboard</span>
                </>
              ) : (
                <>
                  <UserPlus size={20} color="var(--accent)" />
                  <span>Daftar Akun ZyuuBotz SaaS</span>
                </>
              )}
            </div>
            <button className={styles.closeBtn} onClick={onClose} aria-label="Tutup">
              <X size={20} />
            </button>
          </div>

          {/* Mode Switcher */}
          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tabBtn} ${mode === 'login' ? styles.activeTab : ''}`}
              onClick={() => handleTabChange('login')}
            >
              Masuk (Login)
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${mode === 'register' ? styles.activeTab : ''}`}
              onClick={() => handleTabChange('register')}
            >
              Daftar (Register)
            </button>
          </div>

          {/* Form */}
          <form className={styles.form} onSubmit={handleSubmit}>
            {error && (
              <div className={styles.errorBanner}>
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {mode === 'login' ? (
              <>
                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Username atau Email</label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="Masukkan username atau email"
                    value={usernameOrEmail}
                    onChange={(e) => setUsernameOrEmail(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Password</label>
                  <input
                    type="password"
                    className={styles.input}
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Username *</label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="Contoh: toko_sukses"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Nama Tampilan / Bisnis</label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="Contoh: Toko Berkah Abadi"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Email Aktif *</label>
                  <input
                    type="email"
                    className={styles.input}
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Password * (Min. 6 Karakter)</label>
                  <input
                    type="password"
                    className={styles.input}
                    placeholder="Buat password aman"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Nama Bot WhatsApp</label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="Contoh: CS Toko Bot"
                    value={botName}
                    onChange={(e) => setBotName(e.target.value)}
                  />
                </div>
              </>
            )}

            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : mode === 'login' ? (
                'Masuk Sekarang'
              ) : (
                'Daftar & Buat Bot Gratis'
              )}
            </button>

            <div className={styles.switchPrompt}>
              {mode === 'login' ? (
                <>
                  Belum punya akun?
                  <button
                    type="button"
                    className={styles.switchLink}
                    onClick={() => handleTabChange('register')}
                  >
                    Daftar gratis
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?
                  <button
                    type="button"
                    className={styles.switchLink}
                    onClick={() => handleTabChange('login')}
                  >
                    Masuk ke akunmu
                  </button>
                </>
              )}
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default AuthModal;
