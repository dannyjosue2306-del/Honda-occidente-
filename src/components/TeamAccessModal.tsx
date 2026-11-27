import React, { useState } from 'react';
import { RotateCcw, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { MAX_ADMINS, MAX_VIEWERS, PRIMARY_ADMIN_EMAIL } from '../firebase';
import type { TeamMember, TeamRole } from '../types';

interface TeamAccessModalProps {
  isOpen: boolean;
  members: TeamMember[];
  isSaving: boolean;
  onClose: () => void;
  onAddMember: (email: string, displayName: string, role: TeamRole) => Promise<void>;
  onChangeRole: (member: TeamMember, nextRole: TeamRole) => Promise<void>;
  onRemoveMember: (member: TeamMember) => Promise<void>;
  onResetAllData?: () => Promise<void>;
}

export const TeamAccessModal: React.FC<TeamAccessModalProps> = ({
  isOpen,
  members,
  isSaving,
  onClose,
  onAddMember,
  onChangeRole,
  onRemoveMember,
  onResetAllData,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<TeamRole>('viewer');
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const admins = members.filter((m) => m.role === 'admin');
  const viewers = members.filter((m) => m.role === 'viewer');

  const adminsFull = admins.length >= MAX_ADMINS;
  const viewersFull = viewers.length >= MAX_VIEWERS;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim() || cleanEmail.split('@')[0];

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Ingresa un correo electrónico válido de Google.');
      return;
    }

    const alreadyExists = members.some((m) => m.email.toLowerCase() === cleanEmail);
    if (alreadyExists) {
      setError('Este correo ya está registrado en el equipo.');
      return;
    }

    if (role === 'admin' && adminsFull) {
      setError(`Ya existen ${MAX_ADMINS} administradores (límite máximo).`);
      return;
    }
    if (role === 'viewer' && viewersFull) {
      setError(`Ya existen ${MAX_VIEWERS} invitados/observadores (límite máximo).`);
      return;
    }

    setError(null);
    try {
      await onAddMember(cleanEmail, cleanName, role);
      setEmail('');
      setDisplayName('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo agregar al integrante.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white rounded-xl border border-black/10 shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-black/10 flex items-center justify-between shrink-0">
          <div>
            <h2 id="team-modal-title" className="font-display text-lg font-bold text-[#121417]">
              Equipo y Permisos · Control Honda Occidente
            </h2>
            <p className="text-xs text-[#5A6169] mt-0.5">
              Administradores: {admins.length}/{MAX_ADMINS} · Invitados (solo lectura): {viewers.length}/
              {MAX_VIEWERS}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-lg hover:bg-[#F6F7F8] flex items-center justify-center text-[#5A6169] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-6">
          {/* Add Member Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="p-4 rounded-xl bg-[#F6F7F8] border border-black/10 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#121417]">
              <UserPlus className="w-4 h-4 text-[#CC0000]" aria-hidden="true" />
              <span>Autorizar nuevo integrante (Google)</span>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#5A6169] mb-1">
                  Correo de Google *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@gmail.com"
                  className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5A6169] mb-1">Nombre</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ej. Carlos Mendoza"
                  className="w-full px-3 py-2 text-sm bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-[#121417]">Rol:</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as TeamRole)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-black/15 rounded-lg focus:outline-none focus:border-[#CC0000]"
                >
                  <option value="viewer" disabled={viewersFull}>
                    Invitado / Observador — Solo ver ({viewers.length}/{MAX_VIEWERS})
                  </option>
                  <option value="admin" disabled={adminsFull}>
                    Administrador — Modificar ({admins.length}/{MAX_ADMINS})
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isSaving || (adminsFull && viewersFull)}
                className="px-4 py-2 min-h-[38px] rounded-lg bg-[#CC0000] hover:bg-[#A30000] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
              >
                {isSaving ? 'Guardando...' : 'Autorizar Acceso'}
              </button>
            </div>
          </form>

          {/* Administrators List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-semibold text-[#121417] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#CC0000]" aria-hidden="true" />
                <span>Administradores ({admins.length} de {MAX_ADMINS})</span>
              </h3>
              <span className="text-[11px] text-[#5A6169]">Pueden crear, editar y ajustar stock</span>
            </div>
            <ul className="divide-y divide-black/8 border border-black/10 rounded-xl bg-white">
              {admins.map((member) => {
                const isPrimary = member.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
                return (
                  <li
                    key={member.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#121417] truncate">
                        {member.displayName}
                        {isPrimary && (
                          <span className="ml-2 text-[11px] font-normal text-[#5A6169]">
                            · Principal
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[#5A6169] truncate">
                        {member.email}
                      </div>
                    </div>

                    {!isPrimary && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSaving || viewersFull}
                          onClick={() => void onChangeRole(member, 'viewer')}
                          className="text-xs font-medium text-[#5A6169] hover:text-[#121417] disabled:opacity-40 cursor-pointer"
                        >
                          Pasar a Observador
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void onRemoveMember(member)}
                          aria-label={`Quitar a ${member.email}`}
                          className="p-1.5 text-[#5A6169] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Observers / Guests List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-semibold text-[#121417] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#5A6169]" aria-hidden="true" />
                <span>Invitados / Observadores ({viewers.length} de {MAX_VIEWERS})</span>
              </h3>
              <span className="text-[11px] text-[#5A6169]">Solo lectura · sin permisos de edición</span>
            </div>

            {viewers.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-black/15 text-xs text-[#5A6169] text-center">
                Aún no has agregado invitados. Puedes autorizar hasta {MAX_VIEWERS} cuentas de
                Google arriba con acceso de solo lectura.
              </div>
            ) : (
              <ul className="divide-y divide-black/8 border border-black/10 rounded-xl bg-white">
                {viewers.map((member) => (
                  <li
                    key={member.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#121417] truncate">
                        {member.displayName}
                      </div>
                      <div className="text-xs font-mono text-[#5A6169] truncate">
                        {member.email}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isSaving || adminsFull}
                        onClick={() => void onChangeRole(member, 'admin')}
                        className="text-xs font-medium text-[#CC0000] hover:underline disabled:opacity-40 cursor-pointer"
                      >
                        Hacer Admin
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void onRemoveMember(member)}
                        aria-label={`Quitar a ${member.email}`}
                        className="p-1.5 text-[#5A6169] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {onResetAllData && (
            <div className="pt-4 border-t border-black/10 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xs font-semibold text-[#121417]">
                    Reiniciar Sistema a 0
                  </h3>
                  <p className="text-[11px] text-[#5A6169]">
                    Elimina todo el inventario, catálogo, movimientos y ventas para iniciar desde cero. Conserva los accesos del equipo.
                  </p>
                </div>
                {!confirmReset && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setResetDoneMsg(null);
                      setConfirmReset(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Dejar en 0</span>
                  </button>
                )}
              </div>

              {confirmReset && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900">
                  <span>¿Confirmas borrar todo el inventario, catálogo, movimientos y ventas?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void (async () => {
                          try {
                            await onResetAllData();
                            setConfirmReset(false);
                            setResetDoneMsg('Base de datos reiniciada a 0 correctamente.');
                          } catch (err: unknown) {
                            setError(err instanceof Error ? err.message : 'No se pudo reiniciar a 0.');
                            setConfirmReset(false);
                          }
                        })();
                      }}
                      className="px-3 py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? 'Limpiando...' : 'Sí, dejar en 0'}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setConfirmReset(false)}
                      className="px-2.5 py-1.5 rounded-md border border-black/15 bg-white text-[#121417] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {resetDoneMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {resetDoneMsg}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
