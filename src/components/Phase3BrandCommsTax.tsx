import React, { useState } from 'react';
import { AlertTriangle, Bell, Briefcase, Image as ImageIcon, Mail, Palette, Phone, Upload, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BRAND_COLOR_SWATCHES, BRAND_GLYPHS, BRAND_LIMITS, BRAND_PRESETS, BRAND_SHAPES, TAX_SCHEDULE_INFO } from '../game/phase3Config';
import { getBrandConsistency, isValidBrandColor, validateLogoImagePayload, getTaxReport } from '../game/phase3';
import { formatMoney } from '../game/core';
import type { BrandLogoGlyph, BrandLogoShape, TaxSchedule } from '../game/phase3Types';
import type { Phase3Actions } from '../game/phase3Actions';
import type { GameState } from '../game/types';

// ---------------------------------------------------------------------------
// Corporate communication (calls + inbox)
// ---------------------------------------------------------------------------

export function CommsPanel({ state, actions }: { state: GameState; actions: Phase3Actions }) {
  const p3 = state.phase3;
  if (!p3) return null;
  const ringing = p3.calls.filter((c) => c.status === 'ringing');
  const answered = p3.calls.filter((c) => c.status === 'answered' && !c.chosenOptionId);
  const unread = state.messages.filter((m) => !m.read);

  return (
    <div className="space-y-2" data-testid="comms-panel">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ringing</div>
          <div className="font-display text-sm font-extrabold text-[#dc2626]">{ringing.length}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">In call</div>
          <div className="font-display text-sm font-extrabold text-[#2563eb]">{answered.length}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">Unread</div>
          <div className="font-display text-sm font-extrabold text-[#7c3aed]">{unread.length}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">Call log</div>
          <div className="font-display text-sm font-extrabold text-[#1e3a8a]">{p3.callHistory.length}</div>
        </div>
      </div>

      {ringing.length === 0 && answered.length === 0 && (
        <div className="clay-card rounded-2xl p-2.5 text-[11px] font-bold text-slate-500">
          No calls right now. Investors, executives and vendors call when something real happens.
          <button
            type="button"
            onClick={() => actions.onRequestCall()}
            className="clay-btn-blue mt-1.5 w-full cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
          >
            Ask the desk to call me back
          </button>
        </div>
      )}

      {ringing.map((call) => (
        <div key={call.id} className="clay-card rounded-2xl border-2 border-red-200 p-2.5" data-testid={`call-${call.id}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-[#ef4444] text-white">
                <Phone className="h-3.5 w-3.5" />
              </span>
              <div>
                <div className="font-display text-sm font-extrabold text-[#1e3a8a]">{call.fromName}</div>
                <div className="text-[10px] font-bold text-slate-500">
                  {call.fromRole} · {call.subject}
                </div>
              </div>
            </div>
            <span
              className={`rounded-lg px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                call.priority === 'urgent' ? 'bg-red-100 text-red-700' : call.priority === 'high' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
              }`}
            >
              {call.priority}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-bold text-slate-600">{call.opening}</p>
          <div className="mt-1.5 flex gap-1">
            <button
              type="button"
              onClick={() => actions.onAnswerCall(call.id)}
              className="clay-btn-green flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
            >
              Answer
            </button>
            <button
              type="button"
              onClick={() => actions.onDeclineCall(call.id)}
              className="clay-btn-red flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
            >
              Decline
            </button>
          </div>
        </div>
      ))}

      {answered.map((call) => (
        <div key={call.id} className="clay-card rounded-2xl border-2 border-blue-200 p-2.5" data-testid={`call-live-${call.id}`}>
          <div className="flex items-center justify-between">
            <div className="font-display text-sm font-extrabold text-[#1e3a8a]">On the line: {call.fromName}</div>
            <span className="rounded-lg bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-blue-700">in call</span>
          </div>
          <div className="mt-1 grid gap-1">
            {call.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => actions.onResolveCallOption(call.id, opt.id)}
                className="clay-nav-btn cursor-pointer rounded-xl px-2 py-1.5 text-left text-[11px] font-extrabold text-[#1e3a8a]"
              >
                {opt.label}
                <span className="block text-[9px] font-semibold text-slate-500">
                  {opt.hint} — {opt.effectSummary}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {p3.callHistory.length > 0 && (
        <div className="clay-card rounded-2xl p-2 text-[10px] font-bold text-slate-600">
          <div className="mb-1 flex items-center gap-1 uppercase tracking-wide text-slate-400">
            <Bell className="h-3 w-3" /> Call history
          </div>
          {p3.callHistory.slice(0, 8).map((entry) => (
            <div key={entry.id} className="flex items-start justify-between gap-2 border-t border-slate-200 py-0.5 first:border-0">
              <span>
                Day {entry.day} · {entry.fromName}: {entry.outcome || entry.status}
              </span>
              <span className={entry.status === 'declined' || entry.status === 'missed' ? 'text-red-500' : 'text-green-600'}>{entry.status}</span>
            </div>
          ))}
        </div>
      )}

      <div className="clay-card rounded-2xl p-2">
        <div className="mb-1 flex items-center justify-between">
          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
            <Mail className="h-3 w-3" /> CEO inbox
          </div>
          <button type="button" onClick={() => actions.onOpenModal('messages')} className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold">
            Open inbox
          </button>
        </div>
        {state.messages.slice(0, 5).map((msg) => (
          <div key={msg.id} className="flex items-start gap-1.5 border-t border-slate-200 py-0.5 text-[10px] font-bold text-slate-600 first:border-0">
            <span className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${msg.read ? 'bg-slate-300' : 'bg-[#ef4444]'}`} />
            <span className="flex-1">
              <span className="text-[#1e3a8a]">{msg.subject}</span> · {msg.senderName} · {msg.category}
            </span>
            <span className="shrink-0 text-slate-400">d{msg.day}</span>
          </div>
        ))}
        {state.messages.length === 0 && <div className="text-[10px] font-bold text-slate-400">No messages yet.</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Brand identity editor
// ---------------------------------------------------------------------------


export function BrandPanel({ state, actions }: { state: GameState; actions: Phase3Actions }) {
  const brand = state.phase3!.reputation.brandIdentity;
  const [name, setName] = useState(brand.companyName);
  const [mark, setMark] = useState(brand.logoMark);
  const [tagline, setTagline] = useState(brand.tagline);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const consistency = getBrandConsistency(state);
  const p3 = state.phase3!;

  const onFile = (file: File | undefined) => {
    setUploadError(null);
    if (!file) return;
    if (!BRAND_LIMITS.allowedImageTypes.includes(file.type)) {
      setUploadError('Unsupported file — use PNG, JPEG or WebP.');
      actions.onSetBrandIdentity({});
      return;
    }
    if (file.size > BRAND_LIMITS.maxUploadBytes) {
      setUploadError(`Logo is too large (max ${Math.round(BRAND_LIMITS.maxUploadBytes / 1024)} kB).`);
      actions.onSetBrandIdentity({});
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const check = validateLogoImagePayload(result);
      if (!check.ok) {
        setUploadError(check.error ?? 'Invalid image.');
        return;
      }
      actions.onSetBrandIdentity({ imageDataUrl: result });
    };
    reader.onerror = () => setUploadError('Could not read that file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2" data-testid="brand-panel">
      <div className="clay-card flex items-center gap-2.5 rounded-2xl p-2.5">
        <BrandLogo brand={brand} size={62} />
        <div className="min-w-0 flex-1">
          <div className="font-display truncate text-sm font-extrabold text-[#1e3a8a]">{brand.companyName}</div>
          <div className="truncate text-[11px] font-bold text-slate-500">{brand.tagline || 'No tagline yet'}</div>
          <div className="mt-1 flex items-center gap-1.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#dbeafe]">
              <div className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] to-[#7c3aed]" style={{ width: `${consistency}%` }} />
            </div>
            <span className="text-[10px] font-extrabold text-[#4c1d95]">{consistency}/100 consistent</span>
          </div>
        </div>
      </div>

      <div className="clay-card rounded-2xl p-2.5">
        <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
          <Palette className="h-3 w-3" /> Identity presets
        </div>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {BRAND_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => actions.onApplyBrandPreset(preset.id)}
              className="clay-nav-btn flex cursor-pointer items-center gap-1.5 rounded-xl px-1.5 py-1 text-left text-[10px] font-extrabold text-[#1e3a8a]"
            >
              <span className="h-4 w-4 shrink-0 rounded-md" style={{ background: `linear-gradient(140deg, ${preset.primaryColor}, ${preset.secondaryColor})` }} />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="clay-card space-y-1.5 rounded-2xl p-2.5 text-[10px] font-bold text-slate-600">
        <label className="flex flex-col">
          Company name
          <input
            value={name}
            maxLength={BRAND_LIMITS.maxCompanyNameLength}
            onChange={(e) => setName(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-2 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Logo mark (1–{BRAND_LIMITS.maxLogoMarkLength} characters)
          <input
            value={mark}
            maxLength={BRAND_LIMITS.maxLogoMarkLength}
            onChange={(e) => setMark(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-2 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <label className="flex flex-col">
          Tagline
          <input
            value={tagline}
            maxLength={BRAND_LIMITS.maxTaglineLength}
            onChange={(e) => setTagline(e.target.value)}
            className="mt-0.5 rounded-lg border border-blue-200 px-2 py-1 text-[11px] font-bold text-[#1e3a8a]"
          />
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex flex-col">
            Logo shape
            <select
              value={brand.shape}
              onChange={(e) => actions.onSetBrandIdentity({ shape: e.target.value as BrandLogoShape })}
              className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
            >
              {BRAND_SHAPES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col">
            Symbol
            <select
              value={brand.glyph}
              onChange={(e) => actions.onSetBrandIdentity({ glyph: e.target.value as BrandLogoGlyph })}
              className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
            >
              {BRAND_GLYPHS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['primaryColor', 'secondaryColor', 'accentColor'] as const).map((key) => (
            <label key={key} className="flex flex-col capitalize">
              {key.replace('Color', '')}
              <span className="mt-0.5 flex items-center gap-1">
                <input
                  type="color"
                  value={isValidBrandColor(brand[key]) ? brand[key] : '#2563eb'}
                  onChange={(e) => actions.onSetBrandIdentity({ [key]: e.target.value })}
                  className="h-7 w-8 cursor-pointer rounded border border-blue-200 bg-white p-0.5"
                  aria-label={`${key} picker`}
                />
                <span className="text-[9px] text-slate-500">{brand[key]}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {BRAND_COLOR_SWATCHES.slice(0, 10).map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => actions.onSetBrandIdentity({ primaryColor: color })}
              aria-label={`Set primary ${color}`}
              className="h-5 w-5 cursor-pointer rounded-md border border-white shadow-sm"
              style={{ background: color }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => actions.onSetBrandIdentity({ companyName: name, logoMark: mark, tagline })}
          className="clay-btn-blue w-full cursor-pointer rounded-xl px-2 py-1.5 text-[11px] font-extrabold"
        >
          Save identity
        </button>
      </div>

      <div className="clay-card rounded-2xl p-2.5 text-[10px] font-bold text-slate-600">
        <div className="mb-1 flex items-center gap-1 uppercase tracking-wide text-slate-400">
          <ImageIcon className="h-3 w-3" /> Logo upload (optional)
        </div>
        <div className="flex items-center gap-2">
          <label className="clay-nav-btn flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-extrabold text-[#1e3a8a]">
            <Upload className="h-3 w-3" /> Choose file
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {brand.imageDataUrl && (
            <button
              type="button"
              onClick={() => actions.onSetBrandIdentity({ imageDataUrl: null })}
              className="clay-btn-red flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-extrabold"
            >
              <X className="h-3 w-3" /> Remove
            </button>
          )}
        </div>
        <div className="mt-1 text-[9px] text-slate-500">
          PNG/JPEG/WebP, max {Math.round(BRAND_LIMITS.maxUploadBytes / 1024)} kB. Files are validated and stored inside the save; an
          invalid file falls back to the shape logo.
        </div>
        {uploadError && (
          <div className="mt-1 flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[10px] font-extrabold text-red-600">
            <AlertTriangle className="h-3 w-3" /> {uploadError}
          </div>
        )}
      </div>

      <div className="clay-card rounded-2xl p-2 text-[10px] font-bold text-slate-600">
        <div className="mb-1 uppercase tracking-wide text-slate-400">Identity history</div>
        {p3.brandHistory.length === 0 && <div className="text-slate-400">No changes yet.</div>}
        {p3.brandHistory.slice(0, 6).map((h) => (
          <div key={h.id} className="border-t border-slate-200 py-0.5 first:border-0">
            Day {h.day} · {h.change}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tax panel
// ---------------------------------------------------------------------------

export function TaxPanel({ state, actions }: { state: GameState; actions: Phase3Actions }) {
  const p3 = state.phase3!;
  const report = getTaxReport(state);
  const [rate, setRate] = useState(String(p3.taxConfig.ratePct));
  const [due, setDue] = useState(String(p3.taxConfig.dueDays));
  const [penalty, setPenalty] = useState(String(p3.taxConfig.penaltyRatePct));

  return (
    <div className="space-y-2" data-testid="tax-panel">
      <div className="flex items-center justify-between rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
        <div className="font-display text-sm font-extrabold text-[#065f46]">Corporate tax</div>
        <div className="text-[10px] font-bold text-emerald-700">
          {report.outstanding > 0 ? `${formatMoney(report.outstanding)} outstanding` : 'All settled'}
        </div>
      </div>

      {report.warning && (
        <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-2 py-1.5 text-[10px] font-extrabold text-amber-700">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {report.warning}
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[9px] font-bold uppercase text-slate-500">Paid</div>
          <div className="font-display text-xs font-extrabold text-[#065f46]">{formatMoney(report.paidTotal)}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[9px] font-bold uppercase text-slate-500">Outstanding</div>
          <div className="font-display text-xs font-extrabold text-[#dc2626]">{formatMoney(report.outstanding)}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[9px] font-bold uppercase text-slate-500">Penalties</div>
          <div className="font-display text-xs font-extrabold text-[#b45309]">{formatMoney(report.penaltiesTotal)}</div>
        </div>
        <div className="clay-card rounded-xl px-2 py-1.5">
          <div className="text-[9px] font-bold uppercase text-slate-500">Reserve cover</div>
          <div className="font-display text-xs font-extrabold text-[#1e3a8a]">{Math.round(report.reserveRatio * 100)}%</div>
        </div>
      </div>

      <div className="clay-card space-y-1.5 rounded-2xl p-2.5 text-[10px] font-bold text-slate-600">
        <div className="uppercase tracking-wide text-slate-400">Settings</div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <label className="flex flex-col">
            Rate (%)
            <input
              type="number"
              min={0}
              max={40}
              step="0.5"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
            />
          </label>
          <label className="flex flex-col">
            Grace days
            <input
              type="number"
              min={0}
              max={30}
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
            />
          </label>
          <label className="flex flex-col">
            Penalty %/day
            <input
              type="number"
              min={0}
              max={5}
              step="0.1"
              value={penalty}
              onChange={(e) => setPenalty(e.target.value)}
              className="mt-0.5 rounded-lg border border-blue-200 px-1.5 py-1 text-[11px] font-bold text-[#1e3a8a]"
            />
          </label>
          <label className="flex flex-col">
            Schedule
            <select
              value={p3.taxConfig.schedule}
              onChange={(e) => actions.onSetTaxConfig({ schedule: e.target.value as TaxSchedule })}
              className="mt-0.5 rounded-lg border border-blue-200 px-1 py-1 text-[11px] font-bold text-[#1e3a8a]"
            >
              {(Object.keys(TAX_SCHEDULE_INFO) as TaxSchedule[]).map((key) => (
                <option key={key} value={key}>
                  {TAX_SCHEDULE_INFO[key].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => actions.onSetTaxConfig({ ratePct: Number(rate), dueDays: Number(due), penaltyRatePct: Number(penalty) })}
            className="clay-btn-blue cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold"
          >
            Save settings
          </button>
          <button
            type="button"
            onClick={() => actions.onSetTaxConfig({ autoPay: !p3.taxConfig.autoPay })}
            className="clay-nav-btn cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold text-[#1e3a8a]"
          >
            Auto-pay: {p3.taxConfig.autoPay ? 'on' : 'off'}
          </button>
          <button type="button" onClick={() => actions.onFileTaxNow()} className="clay-btn-gold cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-extrabold">
            File &amp; pay now
          </button>
        </div>
        <div className="text-[9px] text-slate-500">
          Simulated corporate tax for this game only — it is not a representation of any real tax code.
        </div>
      </div>

      <div className="clay-card rounded-2xl p-2 text-[10px] font-bold text-slate-600">
        <div className="mb-1 flex items-center gap-1 uppercase tracking-wide text-slate-400">
          <Briefcase className="h-3 w-3" /> Filings
        </div>
        {p3.taxFilings.length === 0 && <div className="text-slate-400">No filings yet — they appear at each period close.</div>}
        {p3.taxFilings.slice(0, 8).map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-2 border-t border-slate-200 py-1 first:border-0">
            <div>
              <div className="text-[#1e3a8a]">
                Day {f.periodStartDay}–{f.periodEndDay} · {f.ratePct}% of {formatMoney(f.taxableProfit)}
              </div>
              <div className="text-[9px] text-slate-500">
                {formatMoney(f.amount)} due day {f.dueDay}
                {f.penalty > 0 ? ` · ${formatMoney(f.penalty)} penalty` : ''}
                {f.paidAmount > 0 ? ` · paid ${formatMoney(f.paidAmount)}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className={`rounded-md px-1 py-0.5 text-[9px] font-extrabold uppercase ${f.status === 'paid' ? 'bg-green-100 text-green-700' : f.status === 'late' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                {f.status}
              </span>
              {(f.status === 'pending' || f.status === 'late') && (
                <button
                  type="button"
                  onClick={() => actions.onPayTaxFiling(f.id)}
                  className="clay-btn-green cursor-pointer rounded-md px-1.5 py-0.5 text-[9px] font-extrabold"
                >
                  Pay
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
