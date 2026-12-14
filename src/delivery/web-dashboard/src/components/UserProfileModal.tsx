import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext.js';
import { useDialog } from '../context/DialogContext.js';
import {
  User,
  Shield,
  Key,
  AlertCircle,
  Sparkles,
  Server,
  Lock,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  Dices,
  Check
} from 'lucide-react';
import { getMinecraftBodyUrl, getMinecraftAvatarUrl, STEVE_AVATAR_SVG } from '../utils/minecraft-skin.js';
import { Button, ModalShell, SegmentedControl } from './ui/index.js';

export interface UserProfileModalProps {
  isOpen: boolean;
  initialTab?: 'profile' | 'security';
  onClose: () => void;
}

const SKIN_PRESETS = ['Notch', 'jeb_', 'Steve', 'Alex', 'Dinnerbone', 'MHF_Steve'];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  initialTab = 'profile',
  onClose
}) => {
  const { user, updateProfile, updatePassword } = useAuth();
  const { toast } = useDialog();

  const [activeTab, setActiveTab] = useState<'profile' | 'security'>(initialTab);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [minecraftUsername, setMinecraftUsername] = useState(user?.minecraftUsername || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passSuccess, setPassSuccess] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [copiedGenerated, setCopiedGenerated] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(user?.mustChangePassword ? 'security' : initialTab);
      setDisplayName(user?.displayName || '');
      setMinecraftUsername(user?.minecraftUsername || '');
      setProfileError(null);
      setPassError(null);
    }
  }, [isOpen, initialTab, user]);

  const passwordStrength = useMemo(() => {
    if (!newPassword) {
      return { score: 0, label: 'Sin clave', color: 'bg-white/[0.08]', textColor: 'text-slate-500' };
    }
    let score = 0;
    if (newPassword.length >= 8) score += 25;
    if (newPassword.length >= 12) score += 25;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 20;
    if (/\d/.test(newPassword)) score += 15;
    if (/[^A-Za-z0-9]/.test(newPassword)) score += 15;

    if (score < 40) return { score, label: 'Débil', color: 'bg-rose-500', textColor: 'text-rose-400' };
    if (score < 70) return { score, label: 'Aceptable', color: 'bg-amber-400', textColor: 'text-amber-400' };
    if (score < 90) return { score, label: 'Fuerte', color: 'bg-cyan-400', textColor: 'text-cyan-400' };
    return { score: 100, label: 'Grado Militar', color: 'bg-emerald-400', textColor: 'text-emerald-400' };
  }, [newPassword]);

  if (!user) return null;

  const generateSecurePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-=';
    const array = new Uint32Array(16);
    window.crypto.getRandomValues(array);
    const generated = Array.from(array, (x) => chars[x % chars.length]).join('');
    setNewPassword(generated);
    setConfirmPassword(generated);
    setShowNewPass(true);
    navigator.clipboard.writeText(generated);
    setCopiedGenerated(true);
    toast('Clave segura de 16 caracteres generada y copiada', 'info');
    setTimeout(() => setCopiedGenerated(false), 2500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setProfileError(null);
    setProfileSuccess(false);

    try {
      await updateProfile({
        displayName: displayName.trim(),
        minecraftUsername: minecraftUsername.trim()
      });
      setProfileSuccess(true);
      toast('Perfil e identidad de operador actualizados', 'success');
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el perfil';
      setProfileError(msg);
      toast(msg, 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(false);

    if (newPassword.length < 8) {
      setPassError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError('La confirmación de la contraseña no coincide.');
      return;
    }

    setIsChangingPass(true);
    try {
      await updatePassword(currentPassword, newPassword);
      setPassSuccess(true);
      toast('Contraseña de operador actualizada correctamente', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setPassSuccess(false);
        if (user.mustChangePassword) {
          onClose();
        }
      }, 1800);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al cambiar la contraseña';
      setPassError(msg);
      toast(msg, 'error');
    } finally {
      setIsChangingPass(false);
    }
  };

  const previewNick = minecraftUsername.trim() || user.username || 'Steve';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Credencial de Operador"
      subtitle={`@${user.username} · ID ${user.id.slice(0, 8)}`}
      icon={
        <img
          src={getMinecraftAvatarUrl(previewNick, 36)}
          alt={previewNick}
          onError={(e) => {
            (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
          }}
          className="w-full h-full object-cover rounded-lg"
        />
      }
      badge={user.role}
      badgeTone="emerald"
      maxWidth="2xl"
    >
      <div className="space-y-6">
        <SegmentedControl
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'profile', label: 'Identidad & Skin 3D', icon: <User className="w-3.5 h-3.5" /> },
            {
              value: 'security',
              label: 'Seguridad & Contraseña',
              icon: <Key className="w-3.5 h-3.5" />,
              badge: user.mustChangePassword ? '!' : undefined
            }
          ]}
        />

        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="flex flex-col items-center justify-between eh-recessed rounded-2xl p-4 text-center">
              <div className="w-full flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-2">
                <span>Skin 3D</span>
                <Sparkles className="w-3 h-3 text-emerald-400" />
              </div>

              <div className="w-36 h-48 rounded-xl bg-black/40 border border-white/[0.06] flex items-center justify-center p-2 overflow-hidden">
                <img
                  src={getMinecraftBodyUrl(previewNick, 180)}
                  alt={`Skin de ${previewNick}`}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = STEVE_AVATAR_SVG;
                  }}
                  className="max-h-full object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.8)]"
                />
              </div>

              <div className="mt-3 w-full space-y-2">
                <div>
                  <span className="text-xs font-mono font-semibold text-white block truncate">
                    {previewNick}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono block">
                    Mojang / Crafatar Render
                  </span>
                </div>

                <div className="pt-2 border-t border-white/[0.06] flex flex-wrap justify-center gap-1">
                  {SKIN_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMinecraftUsername(preset)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors cursor-pointer ${
                        minecraftUsername.toLowerCase() === preset.toLowerCase()
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35 font-semibold'
                          : 'bg-white/[0.03] text-slate-400 border-white/[0.07] hover:text-white'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="md:col-span-2 space-y-4">
              {profileSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 text-xs flex items-center gap-2 animate-login-alert">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Identidad sincronizada con éxito.</span>
                </div>
              )}

              {profileError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2 animate-login-alert">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-400">
                    Identificador (@username)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={user.username}
                    className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-400 font-mono cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    Alias de Operador
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Comandante Xavier"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Nickname de Minecraft (Skin Vinculada)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Notch, jeb_ o tu cuenta oficial"
                  value={minecraftUsername}
                  onChange={(e) => setMinecraftUsername(e.target.value)}
                  className="w-full h-10 px-3 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 font-mono"
                />
                <span className="text-[11px] text-slate-500 block">
                  Se utiliza para renderizar tu avatar en el sidebar, auditoría y gestión de usuarios.
                </span>
              </div>

              <div className="p-3.5 rounded-xl eh-recessed text-xs space-y-2 font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Nivel de autorización</span>
                  </span>
                  <span className="font-semibold text-emerald-300">{user.role}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Alcance de nodos</span>
                  </span>
                  <span className="text-slate-200">
                    {user.role === 'ADMIN' || !user.allowedServers || user.allowedServers.includes('*')
                      ? 'Acceso Global (*)'
                      : `${user.allowedServers.length} instancia(s)`}
                  </span>
                </div>
              </div>

              <div className="pt-1 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={isSavingProfile}
                  leftIcon={<Save className="w-4 h-4" />}
                >
                  {isSavingProfile ? 'Sincronizando...' : 'Guardar Identidad'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'security' && (
          <form onSubmit={handleChangePassword} className="max-w-lg mx-auto space-y-4">
            {user.mustChangePassword && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-200 text-xs space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Key className="w-4 h-4 text-amber-400" />
                  <span>Rotación de clave obligatoria</span>
                </div>
                <p className="text-[11px] text-amber-200/85 leading-relaxed">
                  Tu cuenta tiene una clave temporal o por defecto. Define una contraseña segura para proteger el acceso.
                </p>
              </div>
            )}

            {passSuccess && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 text-xs flex items-center gap-2 animate-login-alert">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Contraseña actualizada y cifrada con éxito.</span>
              </div>
            )}

            {passError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2 animate-login-alert">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{passError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Contraseña Actual
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña vigente..."
                  className="w-full h-10 pl-3.5 pr-10 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 font-mono"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  aria-label="Mostrar u ocultar contraseña actual"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-300">
                  Nueva Contraseña (mín. 8 caracteres)
                </label>
                <button
                  type="button"
                  onClick={generateSecurePassword}
                  className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {copiedGenerated ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Dices className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedGenerated ? 'Copiada' : 'Generar clave segura'}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nueva clave de acceso..."
                  className="w-full h-10 pl-3.5 pr-10 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 font-mono"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowNewPass(!showNewPass)}
                  aria-label="Mostrar u ocultar nueva contraseña"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="pt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-slate-500">Entropía</span>
                  <span className={`font-medium ${passwordStrength.textColor}`}>
                    {passwordStrength.label} ({passwordStrength.score}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/45 border border-white/[0.06] overflow-hidden">
                  <div
                    className={`h-full transition-[width,background-color] duration-200 ease-out ${passwordStrength.color}`}
                    style={{ width: `${passwordStrength.score}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Confirmar Nueva Contraseña
              </label>
              <input
                type={showNewPass ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la nueva contraseña..."
                className="w-full h-10 px-3.5 text-xs eh-recessed rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-400/60 font-mono"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={isChangingPass}
              leftIcon={<Lock className="w-4 h-4" />}
              className="w-full"
            >
              {isChangingPass ? 'Cifrando y Actualizando...' : 'Actualizar Contraseña'}
            </Button>
          </form>
        )}
      </div>
    </ModalShell>
  );
};
