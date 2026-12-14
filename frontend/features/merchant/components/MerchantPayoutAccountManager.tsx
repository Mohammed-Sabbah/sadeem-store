'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import type { PayoutAccount } from '../types/merchant.types';
import {
  findDuplicatePayoutAccount,
  maskedAccountNumber,
  parsePayoutAccounts,
  payoutAccountsStorageKey,
  payoutProviders,
  providerById,
  savePayoutAccounts,
} from './merchantPayoutAccounts';

type EditorView = 'list' | 'picker' | 'form' | 'discard';
type OpenedFrom = 'add' | 'manage';

const inputClass = 'min-h-[52px] w-full rounded-[8px] border border-brand-border bg-brand-bg px-3 text-[13px] text-brand-dark';
const fieldLabel = 'mb-1.5 block text-xs font-bold text-brand-muted';

function accountCountLabel(count: number) {
  if (count === 0) return 'ما في حساب استلام مضاف';
  if (count === 1) return 'حساب واحد محفوظ';
  if (count === 2) return 'حسابان محفوظان';
  return `${count.toLocaleString('ar-PS')} حسابات محفوظة`;
}

export default function MerchantPayoutAccounts({
  storeId,
}: {
  storeId: string | null;
}) {
  const [accounts, setAccounts] = useState<PayoutAccount[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parsePayoutAccounts(localStorage.getItem(payoutAccountsStorageKey(storeId || 'no-store')));
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<EditorView>('list');
  const [openedFrom, setOpenedFrom] = useState<OpenedFrom>('add');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [providerId, setProviderId] = useState<PayoutAccount['transferProvider'] | null>(null);
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const provider = providerId ? providerById(providerId) : undefined;
  const editingAccount = editingIndex !== null ? accounts[editingIndex] : undefined;
  const dirty = view === 'form' && (
    accountName.trim() !== (editingAccount?.accountName ?? '') ||
    accountNumber.trim() !== (editingAccount?.accountNumber ?? '')
  );

  function persist(next: PayoutAccount[]) {
    try { if (!savePayoutAccounts(localStorage, storeId || 'no-store', next)) return false; }
    catch { return false; }
    setAccounts(next);
    return true;
  }

  function closeEditor() {
    setOpen(false);
    setView('list');
    setEditingIndex(null);
    setProviderId(null);
    setAccountName('');
    setAccountNumber('');
    setError('');
  }

  function requestClose() {
    if (view === 'discard') { setView('form'); return; }
    if (dirty) { setView('discard'); return; }
    closeEditor();
  }

  function returnFromPicker() {
    if (openedFrom === 'manage') setView('list');
    else closeEditor();
  }

  function openAdd() {
    setOpenedFrom('add');
    setEditingIndex(null);
    setProviderId(null);
    setAccountName('');
    setAccountNumber('');
    setError('');
    setStatus('');
    setView('picker');
    setOpen(true);
  }

  function openManage() {
    setOpenedFrom('manage');
    setEditingIndex(null);
    setStatus('');
    setView('list');
    setOpen(true);
  }

  function startEdit(index: number) {
    const account = accounts[index];
    if (!account) return;
    setEditingIndex(index);
    setProviderId(account.transferProvider);
    setAccountName(account.accountName);
    setAccountNumber(account.accountNumber);
    setError('');
    setStatus('');
    setView('form');
  }

  function startAddFromList() {
    setEditingIndex(null);
    setProviderId(null);
    setAccountName('');
    setAccountNumber('');
    setError('');
    setView('picker');
  }

  function chooseProvider(id: PayoutAccount['transferProvider']) {
    setProviderId(id);
    setError('');
    setView('form');
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!providerId) return;
    const candidate: PayoutAccount = {
      transferProvider: providerId,
      accountName: accountName.trim(),
      accountNumber: accountNumber.trim(),
    };
    if (!candidate.accountName) { setError('أدخل اسم صاحب الحساب.'); return; }
    if (!candidate.accountNumber) { setError(`أدخل ${providerById(providerId)?.numberLabel || 'رقم الحساب'}.`); return; }
    if (findDuplicatePayoutAccount(accounts, candidate, editingIndex ?? -1)) {
      setError('هذا الحساب مضاف من قبل لدى نفس الجهة.');
      return;
    }
    if (!persist(editingIndex !== null
      ? accounts.map((entry, index) => (index === editingIndex ? candidate : entry))
      : [...accounts, candidate])) {
      setError('تعذر حفظ الحساب على هذا الجهاز. تحقق من إعدادات التخزين وحاول مجدداً.');
      return;
    }
    setStatus('تم حفظ حساب الاستلام على هذا الجهاز.');
    setEditingIndex(null);
    setProviderId(null);
    setAccountName('');
    setAccountNumber('');
    setError('');
    setOpenedFrom('manage');
    setView('list');
  }

  const title = view === 'list' ? 'حسابات استلام الأرباح'
    : view === 'picker' ? 'اختَر جهة الاستلام'
    : view === 'discard' ? 'تجاهل التغييرات؟'
    : editingAccount ? 'تعديل حساب الاستلام' : 'إضافة حساب استلام';

  const footer = view === 'list'
    ? <Button className="w-full" onClick={startAddFromList}>إضافة حساب استلام</Button>
    : view === 'picker'
      ? <Button variant="secondary" className="w-full" onClick={returnFromPicker}>إلغاء</Button>
      : view === 'discard'
        ? <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setView('form')}>متابعة التعديل</Button>
          <Button variant="danger" className="flex-1" onClick={closeEditor}>تجاهل التغييرات</Button>
        </div>
        : <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={requestClose}>إلغاء</Button>
          <Button form="merchant-payout-account-form" type="submit" className="flex-1">حفظ الحساب</Button>
        </div>;

  return <>
    <section className="rounded-[14px] border border-brand-border bg-brand-surface" aria-labelledby="merchant-payout-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <h2 id="merchant-payout-heading" className="m-0 text-sm font-black text-brand-dark">حسابات استلام الأرباح</h2>
          <p className="m-0 mt-0.5 text-xs leading-5 text-brand-muted">{accountCountLabel(accounts.length)}</p>
          <p className="m-0 mt-0.5 text-[11px] leading-5 text-brand-muted">تُحفظ حسابات الاستلام على جهازك حالياً ولا تُرسل للخادم.</p>
        </div>
        {accounts.length === 0
          ? <Button size="sm" onClick={openAdd}>إضافة حساب</Button>
          : <Button size="sm" variant="secondary" onClick={openManage}>إدارة الحسابات</Button>}
      </div>
    </section>

    {open && <Drawer isOpen onClose={requestClose} title={title} size="sm" containFocus
      className="[&_button]:min-h-11 [&_button]:min-w-11" footer={footer}>
      {view === 'list' && <div>
        {status && <p role="status" className="m-0 mb-3 rounded-lg border border-brand-border bg-brand-surface-alt p-3 text-xs">{status}</p>}
        {accounts.length === 0
          ? <p className="m-0 text-center text-sm leading-6 text-brand-muted">ما في حساب استلام مضاف بعد.</p>
          : <ul className="m-0 list-none divide-y divide-brand-border p-0" aria-label="الحسابات المحفوظة">
            {accounts.map((account, index) => {
              const itemProvider = providerById(account.transferProvider);
              if (!itemProvider) return null;
              return <li key={`${account.transferProvider}-${account.accountNumber}-${index}`}>
                <button type="button" onClick={() => startEdit(index)}
                  aria-label={`تعديل حساب ${account.accountName} لدى ${itemProvider.name} المنتهي بـ ${account.accountNumber.slice(-4)}`}
                  className="flex min-h-11 w-full items-center gap-3 py-3 text-right">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={itemProvider.icon} alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md object-contain" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm text-brand-dark">{itemProvider.name}</strong>
                    <span className="block truncate text-xs text-brand-muted">{account.accountName}</span>
                  </span>
                  <bdi className="shrink-0 text-xs tabular-nums text-brand-muted">{maskedAccountNumber(account.accountNumber)}</bdi>
                  <Pencil className="h-4 w-4 shrink-0 text-brand-muted" aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul>}
      </div>}

      {view === 'picker' && <div className="space-y-2" role="group" aria-label="جهات الاستلام">
        {payoutProviders.map(itemProvider => <button key={itemProvider.id} type="button" onClick={() => chooseProvider(itemProvider.id)}
          className="flex min-h-11 w-full items-center gap-3 rounded-[10px] border border-brand-border bg-brand-surface px-3 py-2.5 text-right hover:border-brand-primary">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={itemProvider.icon} alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md object-contain" />
          <span className="text-sm font-bold text-brand-dark">{itemProvider.name}</span>
        </button>)}
      </div>}

      {view === 'form' && provider && <form id="merchant-payout-account-form" onSubmit={submit} className="space-y-4" noValidate>
        <p className="m-0 text-sm font-bold text-brand-dark">{provider.name}</p>
        <div>
          <label className={fieldLabel} htmlFor="merchant-payout-name">اسم صاحب الحساب</label>
          <input id="merchant-payout-name" className={inputClass} value={accountName} maxLength={100} dir="auto" autoComplete="off"
            onChange={event => setAccountName(event.target.value)} />
        </div>
        <div>
          <label className={fieldLabel} htmlFor="merchant-payout-number">{provider.numberLabel}</label>
          <input id="merchant-payout-number" className={inputClass} value={accountNumber} maxLength={50} dir="ltr" autoComplete="off"
            inputMode={provider.inputMode} aria-invalid={Boolean(error)} aria-describedby={error ? 'merchant-payout-error' : undefined}
            onChange={event => { setAccountNumber(event.target.value); setError(''); }} />
          {error && <p id="merchant-payout-error" role="alert" className="m-0 mt-1.5 text-xs text-brand-rose">{error}</p>}
        </div>
      </form>}

      {view === 'discard' && <p className="m-0 text-sm leading-6 text-brand-muted">التغييرات اللي أدخلتها ما انحفظت.</p>}
    </Drawer>}
  </>;
}
