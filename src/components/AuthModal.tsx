import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION, NAV_SPRING } from '../utils/motionPresets';
import { formatFirstLastDisplayName, formatMemberDisplayName } from '../utils/memberNameUtils';
import { sanitizePhoneInput, validatePhoneInput } from '../utils/memberPhoneUtils';
import { normalizeJoinableAccessList } from '../utils/accessUtils';
import { AccessPermission } from '../types';
import { useApp } from '../context/AppContext';
import { useModalEscape } from '../hooks/useModalEscape';
import {
  JoinAccessSelector,
  PasswordStrengthMeter,
  SignupStepper,
  evaluatePasswordStrength
} from './SignupFormParts';
import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile
} from '../firebase';
import {
  getLastSignedInEmail,
  saveLastSignedInEmail,
  storeBrowserPasswordCredential
} from '../utils/authPersistence';
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Library,
  Plus,
  KeyRound,
  LogOut,
  Phone,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    currentUser,
    setNeedsLibraryOnboarding,
    setSignupInProgress,
    completeSignupCreateLibrary,
    completeSignupJoinLibrary,
    handleSignOut
  } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState(() => getLastSignedInEmail());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [libraryChoice, setLibraryChoice] = useState<'create' | 'join'>('create');
  const [libraryName, setLibraryName] = useState('');
  const [libraryIdentifier, setLibraryIdentifier] = useState('');
  const [selectedJoinAccesses, setSelectedJoinAccesses] = useState<AccessPermission[]>(['membre']);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useModalEscape(isAuthModalOpen, () => setIsAuthModalOpen(false), loading);

  const { isStrongEnough: isPasswordStrongEnough } = evaluatePasswordStrength(password);

  const toggleJoinAccess = (acc: AccessPermission) => {
    setErrorMsg('');
    setSelectedJoinAccesses(prev =>
      prev.includes(acc) ? prev.filter(a => a !== acc) : normalizeJoinableAccessList([...prev, acc])
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Veuillez saisir votre adresse e-mail.');
      if (mode === 'signup') setSignupStep(1);
      return;
    }

    if (mode === 'signup') {
      const cleanPhone = sanitizePhoneInput(phone);
      const phoneErr = validatePhoneInput(cleanPhone);
      if (!firstName.trim() || !lastName.trim()) {
        setErrorMsg('Veuillez saisir votre prénom et votre nom de famille.');
        setSignupStep(1);
        return;
      }
      if (phoneErr) {
        setErrorMsg(phoneErr);
        setSignupStep(1);
        return;
      }
      if (!isPasswordStrongEnough) {
        setErrorMsg('Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.');
        setSignupStep(1);
        return;
      }
      if (signupStep === 1) {
        setSignupStep(2);
        return;
      }
      if (libraryChoice === 'create' && !libraryName.trim()) {
        setErrorMsg('Veuillez saisir le nom de votre nouvel espace.');
        return;
      }
      if (libraryChoice === 'join' && !libraryIdentifier.trim()) {
        setErrorMsg("Veuillez saisir l'identifiant de l'espace à rejoindre.");
        return;
      }
      if (libraryChoice === 'join' && selectedJoinAccesses.length === 0) {
        setErrorMsg('Veuillez choisir au moins un accès (Membre ou Régie).');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'signin') {
        const userCred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        saveLastSignedInEmail(cleanEmail);
        storeBrowserPasswordCredential(cleanEmail, password, userCred.user.displayName || undefined);
        setIsAuthModalOpen(false);
      } else if (mode === 'signup') {
        const cleanFirst = firstName.trim().slice(0, 80);
        const cleanLast = lastName.trim().slice(0, 80);
        const cleanPhone = sanitizePhoneInput(phone);
        const finalName = formatFirstLastDisplayName(cleanFirst, cleanLast) || cleanEmail.split('@')[0];
        setSignupInProgress(true);
        try {
          const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
          await updateProfile(userCredential.user, { displayName: finalName });
          saveLastSignedInEmail(cleanEmail);
          storeBrowserPasswordCredential(cleanEmail, password, finalName);
          if (libraryChoice === 'create') {
            await completeSignupCreateLibrary(
              libraryName.trim(),
              '',
              {
                displayName: finalName,
                firstName: cleanFirst,
                lastName: cleanLast,
                ...(cleanPhone ? { phone: cleanPhone } : {})
              },
              { keepProfileOnboardingOpen: true }
            );
          } else {
            await completeSignupJoinLibrary(
              libraryIdentifier.trim(),
              {
                displayName: finalName,
                firstName: cleanFirst,
                lastName: cleanLast,
                ...(cleanPhone ? { phone: cleanPhone } : {})
              },
              selectedJoinAccesses,
              { keepProfileOnboardingOpen: true }
            );
          }
          setIsAuthModalOpen(false);
        } catch (signupErr) {
          if (auth.currentUser) {
            setIsAuthModalOpen(false);
            setNeedsLibraryOnboarding(true);
          }
          throw signupErr;
        } finally {
          setSignupInProgress(false);
        }
      } else if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setSuccessMsg('Un e-mail de réinitialisation vous a été envoyé.');
      }
    } catch (err: any) {
      let msg = err?.message || 'Une erreur est survenue';
      if (err?.code === 'auth/operation-not-allowed') {
        msg = "La connexion par e-mail/mot de passe n'est pas encore activée dans Firebase Console (Authentication → Sign-in method → E-mail/Mot de passe).";
      } else if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/user-not-found' || err?.code === 'auth/wrong-password') {
        msg = 'Identifiants incorrects. Vérifiez votre e-mail et mot de passe.';
      } else if (err?.code === 'auth/email-already-in-use') {
        msg = 'Cet e-mail est déjà utilisé par un autre compte.';
      } else if (err?.code === 'auth/weak-password') {
        msg = 'Le mot de passe doit contenir au moins 6 caractères.';
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <motion.div
          initial={MODAL_BACKDROP_MOTION.initial}
          animate={MODAL_BACKDROP_MOTION.animate}
          exit={MODAL_BACKDROP_MOTION.exit}
          transition={MODAL_BACKDROP_MOTION.transition}
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) setIsAuthModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={MODAL_PANEL_MOTION.initial}
            animate={MODAL_PANEL_MOTION.animate}
            exit={MODAL_PANEL_MOTION.exit}
            transition={MODAL_PANEL_MOTION.transition}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl w-full max-w-md p-6 shadow-2xl relative text-slate-900 dark:text-[#E0E0E0] max-h-[92vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(false)}
              aria-label="Fermer la fenêtre de connexion"
              className="min-h-[36px] min-w-[36px] absolute right-3 top-3 bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-rose-100 dark:hover:bg-rose-900/30 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 text-slate-600 dark:text-gray-400 hover:text-rose-700 dark:hover:text-rose-300 flex items-center justify-center rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] flex items-center justify-center mx-auto mb-3 shadow-sm">
                <UserIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <h2 id="auth-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {mode === 'signin' && 'Changer de compte'}
                {mode === 'signup' && 'Créer un Nouveau Compte'}
                {mode === 'reset' && 'Mot de passe oublié'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-gray-400 mt-1">
                {mode === 'signin' && 'Connectez-vous avec un autre compte Melobook'}
                {mode === 'signup' && 'Créez ou rejoignez un espace puis complétez votre profil'}
                {mode === 'reset' && 'Entrez votre e-mail pour recevoir le lien de réinitialisation'}
              </p>
            </div>

            <div className="relative flex bg-[#F4F6F9] dark:bg-[#0A0A0B] p-1 rounded-xl border border-slate-200 dark:border-[#222224] mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => { setMode('signin'); setSignupStep(1); setErrorMsg(''); setSuccessMsg(''); }}
                className={`relative z-10 flex-1 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  mode === 'signin' ? 'border-transparent text-white' : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'signin' && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    className="absolute inset-0 bg-blue-600 rounded-lg shadow-sm -z-10"
                    transition={NAV_SPRING}
                  />
                )}
                Connexion
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setSignupStep(1); setErrorMsg(''); setSuccessMsg(''); }}
                className={`relative z-10 flex-1 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  mode === 'signup' ? 'border-transparent text-white' : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'signup' && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    className="absolute inset-0 bg-blue-600 rounded-lg shadow-sm -z-10"
                    transition={NAV_SPRING}
                  />
                )}
                Inscription
              </button>
            </div>

            {mode === 'signup' && <SignupStepper activeStep={signupStep} />}

            {errorMsg && (
              <div className="mb-4 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div className="mb-4 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && signupStep === 2 ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => { setLibraryChoice('create'); setErrorMsg(''); }}
                      className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer transition-colors ${
                        libraryChoice === 'create'
                          ? 'bg-blue-600/15 border-blue-500 text-slate-900 dark:text-white'
                          : 'bg-slate-50 dark:bg-[#18181D] border-slate-300 dark:border-[#2C2C34] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                        <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Créer</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">Nouvel espace</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setLibraryChoice('join'); setErrorMsg(''); }}
                      className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer transition-colors ${
                        libraryChoice === 'join'
                          ? 'bg-blue-600/15 border-blue-500 text-slate-900 dark:text-white'
                          : 'bg-slate-50 dark:bg-[#18181D] border-slate-300 dark:border-[#2C2C34] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                        <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Rejoindre</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">Via identifiant unique</p>
                    </button>
                  </div>

                  {libraryChoice === 'create' ? (
                    <div className="relative">
                      <Library className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Nom du nouvel espace"
                        value={libraryName}
                        onChange={(e) => setLibraryName(e.target.value)}
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5 p-3 rounded-xl bg-[#F4F6F9] dark:bg-[#0D0D10] border border-slate-200 dark:border-[#222228]">
                      <div className="relative">
                        <KeyRound className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Identifiant de l'espace"
                          value={libraryIdentifier}
                          onChange={(e) => setLibraryIdentifier(e.target.value.toUpperCase())}
                          className="w-full bg-white dark:bg-[#18181B] border border-slate-300 dark:border-[#2E2E33] rounded-xl pl-9 pr-3 py-2 text-xs font-mono font-bold tracking-wider text-blue-700 dark:text-blue-300 focus:outline-none focus:border-blue-500"
                          required
                        />
                      </div>

                      <JoinAccessSelector
                        selectedAccesses={selectedJoinAccesses}
                        onToggle={toggleJoinAccess}
                        compact
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => { setErrorMsg(''); setSignupStep(1); }}
                      className="px-3.5 py-2.5 rounded-xl bg-[#EDF1F5] dark:bg-[#1A1A20] hover:bg-slate-200 dark:hover:bg-[#24242C] border border-slate-300 dark:border-[#30303A] text-slate-700 dark:text-gray-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Retour</span>
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-500/40 text-white font-semibold text-xs shadow-sm transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{loading ? 'Chargement...' : libraryChoice === 'create' ? 'Créer & continuer' : 'Rejoindre & continuer'}</span>
                      {!loading && <ArrowRight className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {mode === 'signup' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">Prénom</label>
                        <div className="relative">
                          <UserIcon className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            autoComplete="given-name"
                            placeholder="ex: David"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            maxLength={80}
                            className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">Nom de famille</label>
                        <div className="relative">
                          <UserIcon className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            autoComplete="family-name"
                            placeholder="ex: Dupont"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            maxLength={80}
                            className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="modal-auth-email" className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">Adresse e-mail</label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="modal-auth-email"
                        name="email"
                        type="email"
                        autoComplete={mode === 'signup' ? 'email' : 'username'}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="votre.nom@musique.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-gray-300 mb-1">
                        Téléphone <span className="text-slate-500 font-normal">(optionnel)</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          autoComplete="tel"
                          placeholder="+33 6 12 34 56 78"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          maxLength={32}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  )}

                  {mode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-700 dark:text-gray-300">Mot de passe</label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => { setMode('reset'); setErrorMsg(''); setSuccessMsg(''); }}
                            className="px-2 py-0.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1A1A20] border border-slate-200 dark:border-[#2A2A34] text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 cursor-pointer transition-colors"
                          >
                            Mot de passe oublié ?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="modal-auth-password"
                          name={mode === 'signup' ? 'new-password' : 'password'}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-xl pl-9 pr-9 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                          required
                          minLength={mode === 'signup' ? 8 : 6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(prev => !prev)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg bg-white/70 dark:bg-[#26262E] border border-slate-200 dark:border-[#34343E] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {mode === 'signup' && <PasswordStrengthMeter password={password} />}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-500/40 text-white font-semibold text-xs shadow-sm transition-all active:scale-[0.99] disabled:opacity-50 mt-1 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {loading
                        ? 'Chargement...'
                        : mode === 'signin'
                          ? 'Se connecter'
                          : mode === 'signup'
                            ? "Continuer vers l'espace"
                            : 'Envoyer le lien'}
                    </span>
                    {!loading && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </>
              )}
            </form>

            {currentUser && (
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#222224]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAuthModalOpen(false);
                    handleSignOut();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Se déconnecter ({currentUser.email || formatMemberDisplayName(currentUser)})</span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
