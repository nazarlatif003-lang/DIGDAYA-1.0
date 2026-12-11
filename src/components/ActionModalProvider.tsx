import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  PencilLine,
  PlusCircle,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

export type ActionType = 'add' | 'edit' | 'delete' | 'reset' | 'restore';

export interface ConfirmExecutionOptions {
  actionType: ActionType;
  title: string;
  description: string;
  detailText?: string;
  confirmLabel?: string;
  successTitle?: string;
  successMessage: string;
  onConfirm: () => Promise<void> | void;
}

interface ActionModalContextValue {
  confirmAndExecute: (options: ConfirmExecutionOptions) => void;
  showValidationAlert: (title: string, message: string) => void;
}

const ActionModalContext = createContext<ActionModalContextValue | null>(null);

export function useActionModal(): ActionModalContextValue {
  const ctx = useContext(ActionModalContext);
  if (!ctx) {
    throw new Error('useActionModal harus digunakan di dalam ActionModalProvider');
  }
  return ctx;
}

interface ModalState {
  phase: 'confirm' | 'success' | 'alert';
  options: ConfirmExecutionOptions;
  isProcessing: boolean;
  errorMessage: string | null;
}

const ACTION_CONFIG: Record<
  ActionType,
  {
    defaultTitle: string;
    defaultConfirmLabel: string;
    defaultSuccessTitle: string;
    iconBg: string;
    iconColor: string;
    confirmBtnClass: string;
  }
> = {
  add: {
    defaultTitle: 'Konfirmasi Penambahan Data',
    defaultConfirmLabel: 'Ya, Tambahkan Data',
    defaultSuccessTitle: 'Data Berhasil Ditambahkan',
    iconBg: 'bg-blue-50 border-blue-200',
    iconColor: 'text-blue-700',
    confirmBtnClass: 'bg-blue-700 hover:bg-blue-800 text-white',
  },
  edit: {
    defaultTitle: 'Konfirmasi Perubahan Data',
    defaultConfirmLabel: 'Ya, Simpan Perubahan',
    defaultSuccessTitle: 'Data Berhasil Diubah',
    iconBg: 'bg-amber-50 border-amber-200',
    iconColor: 'text-amber-700',
    confirmBtnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  delete: {
    defaultTitle: 'Konfirmasi Pengurangan / Hapus Data',
    defaultConfirmLabel: 'Ya, Hapus Data',
    defaultSuccessTitle: 'Data Berhasil Dihapus',
    iconBg: 'bg-red-50 border-red-200',
    iconColor: 'text-red-700',
    confirmBtnClass: 'bg-red-600 hover:bg-red-700 text-white',
  },
  restore: {
    defaultTitle: 'Konfirmasi Pemulihan Data',
    defaultConfirmLabel: 'Ya, Pulihkan Data',
    defaultSuccessTitle: 'Data Berhasil Dipulihkan',
    iconBg: 'bg-blue-50 border-blue-200',
    iconColor: 'text-blue-700',
    confirmBtnClass: 'bg-blue-700 hover:bg-blue-800 text-white',
  },
  reset: {
    defaultTitle: 'Konfirmasi Reset Data',
    defaultConfirmLabel: 'Ya, Reset Sekarang',
    defaultSuccessTitle: 'Data Berhasil Direset',
    iconBg: 'bg-red-50 border-red-200',
    iconColor: 'text-red-700',
    confirmBtnClass: 'bg-red-600 hover:bg-red-700 text-white',
  },
};

function ActionIcon({ type, className }: { type: ActionType; className?: string }) {
  switch (type) {
    case 'add':
      return <PlusCircle className={className} />;
    case 'edit':
      return <PencilLine className={className} />;
    case 'delete':
      return <Trash2 className={className} />;
    case 'restore':
      return <Upload className={className} />;
    case 'reset':
      return <RotateCcw className={className} />;
  }
}

export function ActionModalProvider({ children }: { children: React.ReactNode }) {
  const [modalState, setModalState] = useState<ModalState | null>(null);

  const confirmAndExecute = useCallback((options: ConfirmExecutionOptions) => {
    setModalState({
      phase: 'confirm',
      options,
      isProcessing: false,
      errorMessage: null,
    });
  }, []);

  const showValidationAlert = useCallback((title: string, message: string) => {
    setModalState({
      phase: 'alert',
      options: {
        actionType: 'edit',
        title,
        description: message,
        successMessage: '',
        onConfirm: () => {},
      },
      isProcessing: false,
      errorMessage: null,
    });
  }, []);

  const handleClose = useCallback(() => {
    setModalState((prev) => (prev?.isProcessing ? prev : null));
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!modalState || modalState.isProcessing) return;
    setModalState((prev) => (prev ? { ...prev, isProcessing: true, errorMessage: null } : null));
    try {
      await modalState.options.onConfirm();
      setModalState((prev) =>
        prev
          ? {
              ...prev,
              phase: 'success',
              isProcessing: false,
              errorMessage: null,
            }
          : null
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses perubahan data.';
      setModalState((prev) =>
        prev ? { ...prev, isProcessing: false, errorMessage: msg } : null
      );
    }
  }, [modalState]);

  const config = modalState ? ACTION_CONFIG[modalState.options.actionType] : null;

  return (
    <ActionModalContext.Provider value={{ confirmAndExecute, showValidationAlert }}>
      {children}

      <AnimatePresence>
        {modalState && config && (
          <motion.div
            key="action-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px] no-print"
            role="dialog"
            aria-modal="true"
          >
            {modalState.phase === 'confirm' && (
              <motion.div
                key="confirm-card"
                initial={{ opacity: 0, scale: 0.92, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <motion.div
                      initial={{ scale: 0.8, rotate: -8 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24, delay: 0.04 }}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${config.iconBg}`}
                    >
                      <ActionIcon
                        type={modalState.options.actionType}
                        className={`h-5 w-5 ${config.iconColor}`}
                      />
                    </motion.div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {modalState.options.title || config.defaultTitle}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        {modalState.options.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={modalState.isProcessing}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                    aria-label="Tutup dialog"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {modalState.options.detailText && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                    {modalState.options.detailText}
                  </div>
                )}

                {modalState.errorMessage && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {modalState.errorMessage}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={modalState.isProcessing}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    disabled={modalState.isProcessing}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap ${config.confirmBtnClass}`}
                  >
                    {modalState.isProcessing
                      ? 'Menyimpan...'
                      : modalState.options.confirmLabel || config.defaultConfirmLabel}
                  </button>
                </div>
              </motion.div>
            )}

            {modalState.phase === 'success' && (
              <motion.div
                key="success-card"
                initial={{ opacity: 0, scale: 0.9, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="w-full max-w-md rounded-xl border border-emerald-200 bg-white p-6 text-center shadow-xl"
              >
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 22, delay: 0.05 }}
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50"
                >
                  <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                </motion.div>
                <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  {modalState.options.successTitle || config.defaultSuccessTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {modalState.options.successMessage}
                </p>
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                  >
                    Oke, Mengerti
                  </button>
                </div>
              </motion.div>
            )}

            {modalState.phase === 'alert' && (
              <motion.div
                key="alert-card"
                initial={{ opacity: 0, scale: 0.92, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="w-full max-w-md rounded-xl border border-amber-200 bg-white p-6 shadow-xl"
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50">
                    <AlertTriangle className="h-5 w-5 text-amber-700" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {modalState.options.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {modalState.options.description}
                    </p>
                  </div>
                </div>
                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                  >
                    Tutup
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </ActionModalContext.Provider>
  );
}
