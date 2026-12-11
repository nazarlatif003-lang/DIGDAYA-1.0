import React from 'react';
import { SchoolSettings } from '../types/digdaya';
import { SchoolLogoBadge } from './SchoolLogoBadge';

interface PrintHeaderProps {
  settings: SchoolSettings;
  reportTitle: string;
  reportSubtitle?: string;
}

export function PrintReportHeader({ settings, reportTitle, reportSubtitle }: PrintHeaderProps) {
  const contactParts = [
    settings.alamatSekolah,
    settings.teleponSekolah ? `Telp. ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
  ].filter(Boolean);

  return (
    <div className="print-only mb-6">
      <div className="flex items-center gap-4 border-b-[3px] border-double border-slate-900 pb-3">
        <div className="w-20 shrink-0 flex justify-center">
          <SchoolLogoBadge
            logoDataUrl={settings.logoDataUrl}
            schoolName={settings.namaSekolah}
            sizeClass="h-20 w-20"
          />
        </div>
        <div className="flex-1 text-center">
          {settings.instansi && (
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              {settings.instansi}
            </p>
          )}
          <h1 className="font-display text-lg font-bold uppercase tracking-tight text-slate-950">
            {settings.namaSekolah || 'NAMA SEKOLAH BELUM DIATUR'}
          </h1>
          {settings.npsn && (
            <p className="text-[11px] font-medium text-slate-700 tabular-nums">
              NPSN: {settings.npsn}
            </p>
          )}
          {contactParts.length > 0 && (
            <p className="mt-0.5 text-[11px] text-slate-700">{contactParts.join(' · ')}</p>
          )}
        </div>
        <div className="w-20 shrink-0" aria-hidden="true" />
      </div>

      <div className="mt-4 text-center">
        <h2 className="font-display text-base font-bold uppercase text-slate-950">{reportTitle}</h2>
        {reportSubtitle && <p className="mt-0.5 text-xs text-slate-700">{reportSubtitle}</p>}
      </div>
    </div>
  );
}

interface PrintSignatureProps {
  settings: SchoolSettings;
  roleLabel?: string;
}

export function PrintSignatureFooter({
  settings,
  roleLabel = 'Guru Mata Pelajaran',
}: PrintSignatureProps) {
  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="print-only mt-10 break-inside-avoid">
      <div className="grid grid-cols-2 gap-12 text-xs text-slate-900">
        <div className="text-center">
          <p>Mengetahui,</p>
          <p className="font-medium">Kepala Sekolah</p>
          <div className="h-16" />
          <p className="font-semibold underline underline-offset-2">
            {settings.namaKepalaSekolah || '........................................'}
          </p>
          <p className="mt-0.5 tabular-nums">
            NIP. {settings.nipKepalaSekolah || '.................................'}
          </p>
        </div>

        <div className="text-center">
          <p>
            {settings.kotaCetak ? `${settings.kotaCetak}, ` : ''}
            {todayFormatted}
          </p>
          <p className="font-medium">{roleLabel}</p>
          <div className="h-16" />
          <p className="font-semibold underline underline-offset-2">
            {settings.namaGuru || '........................................'}
          </p>
          <p className="mt-0.5 tabular-nums">
            NIP. {settings.nipGuru || '.................................'}
          </p>
        </div>
      </div>
    </div>
  );
}
