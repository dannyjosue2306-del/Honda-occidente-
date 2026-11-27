import React from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { HondaBackgroundMark, HondaWingSvg } from './HondaBackgroundMark';

interface AuthGateProps {
  mode: 'login' | 'loading' | 'unauthorized';
  userEmail?: string | null;
  authError?: string | null;
  isSigningIn?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  userEmail,
  authError,
  isSigningIn,
  onSignIn,
  onSignOut,
}) => {
  return (
    <div className="relative min-h-screen bg-[#F6F7F8] border-t-4 border-t-[#CC0000] flex items-center justify-center p-4">
      <HondaBackgroundMark />

      <div className="relative z-10 w-full max-w-md bg-white/95 border border-black/10 rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="text-center space-y-2.5">
          <div className="w-20 h-14 mx-auto rounded-xl bg-[#CC0000] flex items-center justify-center shadow-xs">
            <HondaWingSvg className="w-14 h-10 text-white" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#121417]">
            Control Honda Occidente
          </h1>
        </div>

        {mode === 'loading' && (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#CC0000] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-[#5A6169]">Verificando sesión y permisos...</p>
          </div>
        )}

        {mode === 'login' && (
          <div className="mt-6 space-y-5">
            <p className="text-sm text-[#5A6169] text-center leading-relaxed">
              Inicia sesión con tu cuenta de Google desde tu teléfono o computadora para consultar o
              administrar el inventario de motocicletas.
            </p>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignIn}
              className="w-full min-h-[46px] px-4 py-3 rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-sm font-medium flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              <span>{isSigningIn ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
            </button>

            <div className="pt-3 border-t border-black/8 text-xs text-[#5A6169] text-center">
              Acceso exclusivo para el equipo Control Honda Occidente (2 administradores y 5 invitados de solo lectura).
            </div>
          </div>
        )}

        {mode === 'unauthorized' && (
          <div className="mt-6 space-y-4 text-center">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 mx-auto flex items-center justify-center text-[#B45309]">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-semibold text-[#121417]">
                Correo no autorizado
              </h2>
              <p className="text-xs text-[#5A6169] leading-relaxed">
                Ingresaste como <span className="font-mono font-medium text-[#121417]">{userEmail}</span>,
                pero esta cuenta aún no está registrada en el equipo de Control Honda Occidente. Solicita a
                un administrador que agregue tu correo.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-black/15 hover:bg-[#F6F7F8] text-sm font-medium text-[#121417] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Cambiar cuenta de Google</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
