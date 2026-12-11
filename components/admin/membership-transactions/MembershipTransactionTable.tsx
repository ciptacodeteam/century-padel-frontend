'use client';

import { getMembershipTransactionStatus } from '@/lib/membership-transaction-status';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ManagedDialog
} from '@/components/ui/dialog';
import { PAYMENT_STATUS_BADGE_VARIANT, PAYMENT_STATUS_MAP, ROLE } from '@/lib/constants';
import { formatCurrency } from '@/lib/utils';
import { adminMembershipTransactionsQueryOptions } from '@/queries/admin/membershipTransaction';
import type { MembershipUser } from '@/types/model';
import { IconFileExcel } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { useMemo, useCallback } from 'react';
import {
  MembershipTransactionActions,
  type MembershipAction
} from './MembershipTransactionActions';
import { MembershipTransactionCard } from './MembershipTransactionCard';
import * as React from 'react';
import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CopyButton } from '@/components/ui/clipboard-copy';
import {
  useApproveMembershipTransactionMutation,
  useRejectMembershipTransactionMutation,
  useSuspendMembershipTransactionMutation,
  useTerminateAndRefundMembershipMutation,
  useUnsuspendMembershipTransactionMutation,
  useExportMembershipTransactionsExcel
} from '@/mutations/admin/membershipTransaction';
import { Input } from '@/components/ui/input';
import DatePickerInput from '@/components/ui/date-picker-input';
import { adminProfileQueryOptions } from '@/queries/admin/auth';
import { CancelMembershipTransferDialog } from './CancelMembershipTransferDialog';
import { TransferMembershipBalanceDialog } from './TransferMembershipBalanceDialog';
import { RescheduleMembershipStartDialog } from './RescheduleMembershipStartDialog';
import { useRescheduleMembershipStartMutation } from '@/mutations/admin/membershipTransaction';
import { GrantMembershipComplimentaryDialog } from './GrantMembershipComplimentaryDialog';
import { useGrantMembershipComplimentaryMutation } from '@/mutations/admin/membershipTransaction';
import { useTransferMembershipBalanceMutation } from '@/mutations/admin/membershipTransaction';

const columnHelper = createColumnHelper<MembershipUser>();

const formatDate = (date: Date | string): string => {
  return dayjs(date).format('DD MMM YYYY');
};

const getMembershipRefund = (transaction: MembershipUser) =>
  transaction.invoice?.payment?.meta?.refund;

const MembershipTransactionTable = () => {
  const [source, setSource] = useState<string>('');
  const [statusTab, setStatusTab] = useState('ongoing');
  const [selection, setSelection] = useState<{ id: string; action: MembershipAction } | null>(null);
  const { data: me } = useQuery(adminProfileQueryOptions);
  const { data: transactions = [], isLoading } = useQuery(
    adminMembershipTransactionsQueryOptions(source && source !== 'all' ? { source } : {})
  );

  const { confirmAndMutate: approveTx } = useApproveMembershipTransactionMutation();
  const { confirmAndMutate: rejectTx } = useRejectMembershipTransactionMutation();
  const { mutate: suspendTx } = useSuspendMembershipTransactionMutation();
  const { confirmAndMutate: unsuspendTx } = useUnsuspendMembershipTransactionMutation();
  const { mutate: terminateAndRefundTx } = useTerminateAndRefundMembershipMutation();
  const { mutateAsync: grantComplimentary } = useGrantMembershipComplimentaryMutation();
  const { mutateAsync: rescheduleStart } = useRescheduleMembershipStartMutation();
  const { mutateAsync: transferBalance } = useTransferMembershipBalanceMutation();
  const { mutate: exportExcel, isPending: exporting } = useExportMembershipTransactionsExcel();

  const onAction = useCallback(
    (action: MembershipAction, transaction: MembershipUser) => {
      if (action === 'approve') {
        approveTx(transaction.id);
        return;
      }
      if (action === 'reject') {
        rejectTx({ id: transaction.id });
        return;
      }
      if (action === 'unsuspend') {
        unsuspendTx(transaction.id);
        return;
      }
      setSelection({ id: transaction.id, action });
    },
    [approveTx, rejectTx, unsuspendTx]
  );
  const selected = transactions.find((transaction) => transaction.id === selection?.id);
  const closeDialog = (open: boolean) => {
    if (!open) setSelection(null);
  };

  const columns = useMemo(
    () => [
      columnHelper.accessor('user', {
        header: 'Pelanggan',
        cell: (info) => {
          const user = info.getValue();
          if (!user) return '-';

          const name = user.name || '-';
          const initials = name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);

          return (
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                <AvatarImage src={user.image || undefined} alt={name} />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium">{name}</p>
                <p className="text-muted-foreground text-xs">{user.phone}</p>
              </div>
            </div>
          );
        },
        size: 250
      }),
      columnHelper.accessor('membership', {
        header: 'Membership',
        cell: (info) => {
          const membership = info.getValue();
          if (!membership) return '-';

          return (
            <div>
              <p className="font-medium">{membership.name}</p>
              <p className="text-muted-foreground text-xs">
                {membership.sessions} jam · {membership.duration} hari
              </p>
              {info.row.original.acquisitionType === 'TRANSFER' && (
                <Badge variant="lightInfo" className="mt-1 w-fit">
                  Saldo Transfer
                </Badge>
              )}
            </div>
          );
        },
        size: 200
      }),
      columnHelper.accessor('invoice', {
        header: 'Invoice',
        cell: (info) => {
          const invoice = info.getValue();
          if (!invoice && info.row.original.acquisitionType === 'TRANSFER') {
            return <Badge variant="lightInfo">Transfer</Badge>;
          }
          if (!invoice) return '-';

          return (
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm">{invoice.number}</span>
              <CopyButton variant={'ghost'} size={'sm'} value={invoice.number} />
            </div>
          );
        },
        size: 180
      }),
      columnHelper.accessor('startDate', {
        header: 'Periode',
        cell: (info) => {
          const row = info.row.original;

          return (
            <div className="text-sm">
              <p className="font-medium">{formatDate(row.startDate)}</p>
              <p className="text-muted-foreground text-xs">
                s.d. {row.endDate ? formatDate(row.endDate) : '-'}
              </p>
            </div>
          );
        },
        size: 160
      }),
      columnHelper.accessor('remainingSessions', {
        header: 'Sisa',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="text-sm">
              <p>{info.getValue()} jam</p>
              {(row.totalComplimentarySessions ?? 0) > 0 && (
                <p className="text-muted-foreground text-xs">
                  Complimentary: {row.remainingComplimentarySessions ?? 0} jam
                </p>
              )}
              <p className="text-muted-foreground text-xs">{row.remainingDuration} hari</p>
            </div>
          );
        },
        size: 120
      }),
      columnHelper.display({
        id: 'status',
        header: 'Status',
        cell: (info) => {
          const row = info.row.original;
          const membershipStatus = getMembershipTransactionStatus(row);

          return (
            <div className="flex flex-col gap-1">
              <Badge variant={membershipStatus.variant} className="w-fit">
                {membershipStatus.label}
              </Badge>
              {row.acquisitionType === 'TRANSFER' && (
                <Badge variant="lightInfo" className="w-fit">
                  Saldo Transfer
                </Badge>
              )}
              {row.invoice?.status && (
                <Badge variant={PAYMENT_STATUS_BADGE_VARIANT[row.invoice.status]} className="w-fit">
                  {PAYMENT_STATUS_MAP[row.invoice.status]}
                </Badge>
              )}
            </div>
          );
        },
        size: 120
      }),
      columnHelper.display({
        id: 'amount',
        header: 'Nominal',
        cell: (info) => {
          const invoice = info.row.original.invoice;
          if (!invoice && info.row.original.acquisitionType === 'TRANSFER') {
            return <span className="text-muted-foreground text-xs">Tidak menambah revenue</span>;
          }
          if (!invoice) return '-';

          return (
            <div className="text-right">
              <p className="font-semibold">{formatCurrency(invoice.total)}</p>
              {getMembershipRefund(info.row.original) && (
                <p className="text-destructive text-xs">
                  Refund {formatCurrency(getMembershipRefund(info.row.original)?.amount || 0)}
                </p>
              )}
              {invoice.payment && (
                <p className="text-muted-foreground text-xs">via {invoice.payment.method.name}</p>
              )}
            </div>
          );
        },
        size: 140
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Tindakan',
        enableHiding: false,
        cell: (info) => (
          <MembershipTransactionActions
            transaction={info.row.original}
            role={me?.role}
            onAction={onAction}
          />
        ),
        size: 140
      })
    ],
    [me?.role, onAction]
  );

  return (
    <div className="max-w-full min-w-0 space-y-4">
      <Tabs value={statusTab} onValueChange={setStatusTab}>
        <TabsList>
          <TabsTrigger value="ongoing">Pemesanan</TabsTrigger>
          <TabsTrigger value="canceled">Dibatalkan</TabsTrigger>
        </TabsList>
        <TabsContent value={statusTab}>
          <DataTable
            key={statusTab}
            columns={columns}
            data={transactions.filter(
              (transaction) =>
                (getMembershipTransactionStatus(transaction).label === 'Canceled') ===
                (statusTab === 'canceled')
            )}
            loading={isLoading}
            enableRowSelection={false}
            getSearchText={(transaction) =>
              [
                transaction.user?.name,
                transaction.user?.phone,
                transaction.membership?.name,
                transaction.invoice?.number
              ]
                .filter(Boolean)
                .join(' ')
            }
            getRowId={(transaction) => transaction.id}
            renderMobileRow={(transaction) => (
              <MembershipTransactionCard
                transaction={transaction}
                role={me?.role}
                onAction={onAction}
              />
            )}
            rightActions={
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 md:flex md:items-center">
                <div className="min-w-0 space-y-1.5 md:flex md:items-center md:gap-2 md:space-y-0">
                  <label
                    htmlFor="source-filter"
                    className="text-muted-foreground block text-xs font-medium md:text-sm"
                  >
                    Sumber:
                  </label>
                  <Select value={source || 'all'} onValueChange={setSource}>
                    <SelectTrigger id="source-filter" className="h-10 w-full md:w-36">
                      <SelectValue placeholder="Semua" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="cashier">Cashier</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportExcel(source && source !== 'all' ? { source } : {})}
                  className="h-10 shrink-0"
                  disabled={exporting}
                >
                  <IconFileExcel />
                  {exporting ? 'Mengekspor…' : 'Ekspor Excel'}
                </Button>
              </div>
            }
          />
        </TabsContent>
      </Tabs>
      <ManagedDialog
        id="membership-transaction-detail"
        open={selection?.action === 'detail' && !!selected}
        onOpenChange={closeDialog}
      >
        <DialogContent className="max-h-[85dvh] min-w-0 overflow-x-hidden overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Detail Membership</DialogTitle>
          </DialogHeader>
          {selected && <MembershipTransactionDetail transaction={selected} />}
        </DialogContent>
      </ManagedDialog>
      {transactions.map((transaction) => (
        <GrantMembershipComplimentaryDialog
          key={transaction.id}
          hideTrigger
          membership={transaction}
          open={selection?.id === transaction.id && selection.action === 'complimentary'}
          onOpenChange={closeDialog}
          onGrant={(payload) => grantComplimentary({ id: transaction.id, ...payload })}
        />
      ))}
      {selected && (
        <>
          <RescheduleMembershipStartDialog
            key={`start-${selected.id}`}
            membership={selected}
            open={selection?.action === 'start-date'}
            onOpenChange={closeDialog}
            onSubmit={(payload) => rescheduleStart({ id: selected.id, ...payload })}
          />
          <TransferMembershipBalanceDialog
            key={`transfer-${selected.id}`}
            hideTrigger
            membership={selected}
            open={selection?.action === 'transfer'}
            onOpenChange={closeDialog}
            onTransfer={(payload) => transferBalance({ id: selected.id, ...payload })}
          />
          <SuspendMembershipDialog
            key={`suspend-${selected.id}`}
            hideTrigger
            dialogId={selected.id}
            open={selection?.action === 'suspend'}
            onOpenChange={closeDialog}
            onSubmit={(reason, endDate) =>
              suspendTx({ id: selected.id, reason, endDate: endDate ?? undefined })
            }
          />
          <TerminateAndRefundMembershipDialog
            key={`terminate-${selected.id}`}
            hideTrigger
            dialogId={selected.id}
            invoiceTotal={selected.invoice?.total || 0}
            open={selection?.action === 'terminate'}
            onOpenChange={closeDialog}
            onSubmit={(payload) => terminateAndRefundTx({ id: selected.id, ...payload })}
          />
        </>
      )}
    </div>
  );
};

const MembershipTransactionDetail = ({ transaction }: { transaction: MembershipUser }) => {
  const { user, membership, invoice } = transaction;
  const { data: me } = useQuery(adminProfileQueryOptions);
  const refund = getMembershipRefund(transaction);

  return (
    <div className="min-w-0 space-y-6 wrap-anywhere">
      {/* Customer Info */}
      <div className="border-b pb-4">
        <h3 className="mb-3 font-semibold">Informasi Pelanggan</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-muted-foreground text-sm">Nama</p>
            <p className="font-medium">{user?.name || '-'}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Nomor Telepon</p>
            <p className="font-medium">{user?.phone || '-'}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Email</p>
            <p className="font-medium">{user?.email || '-'}</p>
          </div>
        </div>
      </div>

      {/* Membership Info */}
      <div className="border-b pb-4">
        <h3 className="mb-3 font-semibold">Detail Membership</h3>
        <div className="space-y-3">
          <div>
            <p className="text-muted-foreground text-sm">Paket</p>
            <div className="flex items-center gap-2">
              <p className="text-lg font-semibold">{membership?.name || '-'}</p>
              {transaction.acquisitionType === 'TRANSFER' && (
                <Badge variant="lightInfo">Saldo Transfer</Badge>
              )}
            </div>
            <p className="text-muted-foreground text-sm">{membership?.description || ''}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <p className="text-muted-foreground text-sm">Jam Paket</p>
              <p className="font-medium">{membership?.sessions || 0} jam</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Durasi</p>
              <p className="font-medium">{membership?.duration || 0} hari</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Harga</p>
              <p className="font-medium">{formatCurrency(membership?.price || 0)}</p>
            </div>
          </div>
          {membership?.benefits && membership.benefits.length > 0 && (
            <div>
              <p className="text-muted-foreground mb-2 text-sm">Benefit</p>
              <ul className="list-inside list-disc space-y-1">
                {membership.benefits.map((benefit) => (
                  <li key={benefit.id} className="text-sm">
                    {benefit.benefit}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {!!transaction.complimentaryGrants?.length && (
        <div className="border-b pb-4">
          <h3 className="mb-3 font-semibold">Riwayat Complimentary</h3>
          <p className="text-muted-foreground mb-2 text-sm">
            Total diberikan: {transaction.totalComplimentarySessions ?? 0} jam · Sisa:{' '}
            {transaction.remainingComplimentarySessions ?? 0} jam · Tidak menambah revenue
          </p>
          {transaction.complimentaryGrants.map((grant) => (
            <div key={grant.id} className="mb-2 rounded border p-3 text-sm">
              <p className="font-medium">
                +{grant.hours} jam · {grant.admin.name}
              </p>
              <p>{grant.reason}</p>
              <p className="text-muted-foreground">
                {dayjs(grant.createdAt).format('DD MMM YYYY HH:mm')}
              </p>
            </div>
          ))}
        </div>
      )}
      {!!transaction.startDateChanges?.length && (
        <div className="border-b pb-4">
          <h3 className="mb-3 font-semibold">Riwayat Tanggal Mulai</h3>
          {transaction.startDateChanges.map((change) => (
            <div key={change.id} className="mb-2 rounded border p-3 text-sm">
              <p className="font-medium">
                {change.admin.name} · {formatDate(change.createdAt)}
              </p>
              <p>
                Mulai: {formatDate(change.previousStartDate)} → {formatDate(change.startDate)}
              </p>
              <p>
                Berakhir: {formatDate(change.previousEndDate)} → {formatDate(change.endDate)}
              </p>
              <p>{change.reason}</p>
            </div>
          ))}
        </div>
      )}
      {/* Transaction Info */}
      <div className="border-b pb-4">
        <h3 className="mb-3 font-semibold">Informasi Transaksi</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-muted-foreground text-sm">Tanggal Mulai</p>
            <p className="font-medium">{formatDate(transaction.startDate)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Tanggal Berakhir</p>
            <p className="font-medium">
              {transaction.endDate ? formatDate(transaction.endDate) : '-'}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Sisa Jam</p>
            <p className="font-medium">{transaction.remainingSessions} jam</p>
            <p className="text-muted-foreground text-sm">
              Berbayar/transfer:{' '}
              {transaction.remainingSessions - (transaction.remainingComplimentarySessions ?? 0)}{' '}
              jam · Complimentary: {transaction.remainingComplimentarySessions ?? 0} jam
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Sisa Durasi</p>
            <p className="font-medium">{transaction.remainingDuration} hari</p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Sumber Saldo</p>
            <p className="font-medium">
              {transaction.acquisitionType === 'TRANSFER' ? 'Transfer member' : 'Pembelian'}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Status</p>
            <div className="flex gap-2">
              <Badge variant={getMembershipTransactionStatus(transaction).variant}>
                {getMembershipTransactionStatus(transaction).label}
              </Badge>
            </div>
          </div>
          {transaction.isSuspended && (
            <>
              <div>
                <p className="text-muted-foreground text-sm">
                  {refund
                    ? 'Alasan Penghentian'
                    : getMembershipTransactionStatus(transaction).label === 'Canceled'
                      ? 'Alasan Pembatalan'
                      : 'Alasan Penangguhan'}
                </p>
                <p className="font-medium">{transaction.suspensionReason || '-'}</p>
              </div>
              {transaction.suspensionEndDate && (
                <div>
                  <p className="text-muted-foreground text-sm">Batas Penangguhan</p>
                  <p className="font-medium">{formatDate(transaction.suspensionEndDate)}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {transaction.incomingTransfer && (
        <div className="border-info/30 bg-info/5 rounded-lg border p-4">
          <h3 className="font-semibold">Transfer Masuk</h3>
          <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Dari</p>
              <p className="font-medium">{transaction.incomingTransfer.fromUser?.name || '-'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Jumlah</p>
              <p className="font-medium">{transaction.incomingTransfer.transferredHours} jam</p>
            </div>
            <div>
              <p className="text-muted-foreground">Diproses oleh</p>
              <p className="font-medium">
                {transaction.incomingTransfer.transferredByAdmin?.name || '-'}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Tanggal</p>
              <p className="font-medium">
                {dayjs(transaction.incomingTransfer.createdAt).format('DD MMM YYYY HH:mm')}
              </p>
            </div>
            <div className="md:col-span-2">
              <p className="text-muted-foreground">Alasan</p>
              <p className="font-medium">{transaction.incomingTransfer.reason}</p>
            </div>
          </div>
          <CancelMembershipTransferDialog
            transfer={transaction.incomingTransfer}
            membershipUserId={transaction.id}
            isSuperAdmin={me?.role === ROLE.ADMIN}
          />
        </div>
      )}

      {!!transaction.outgoingTransfers?.length && (
        <div className="rounded-lg border p-4">
          <h3 className="font-semibold">Riwayat Transfer Keluar</h3>
          <div className="mt-3 space-y-3">
            {transaction.outgoingTransfers.map((transfer) => (
              <div key={transfer.id} className="bg-muted/50 rounded-md p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">
                    {transfer.transferredHours} jam → {transfer.toUser?.name || '-'}
                  </p>
                  <p className="text-muted-foreground">
                    {dayjs(transfer.createdAt).format('DD MMM YYYY HH:mm')}
                  </p>
                </div>
                <p className="text-muted-foreground mt-1">Alasan: {transfer.reason}</p>
                <p className="text-muted-foreground text-xs">
                  Oleh {transfer.transferredByAdmin?.name || '-'}
                </p>
                <CancelMembershipTransferDialog
                  transfer={transfer}
                  membershipUserId={transaction.id}
                  isSuperAdmin={me?.role === ROLE.ADMIN}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invoice Info */}
      {invoice && (
        <div>
          <h3 className="mb-3 font-semibold">Informasi Pembayaran</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <p className="text-muted-foreground text-sm">Nomor Invoice</p>
              <div className="flex items-center gap-2">
                <p className="font-mono font-medium">{invoice.number}</p>
                <CopyButton variant={'ghost'} size={'sm'} value={invoice.number} />
              </div>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Status Pembayaran</p>
              <Badge variant={PAYMENT_STATUS_BADGE_VARIANT[invoice.status]}>
                {PAYMENT_STATUS_MAP[invoice.status]}
              </Badge>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Total Pembayaran</p>
              <p className="text-lg font-semibold">{formatCurrency(invoice.total)}</p>
            </div>
            {invoice.payment && (
              <>
                <div>
                  <p className="text-muted-foreground text-sm">Metode Pembayaran</p>
                  <p className="font-medium">{invoice.payment.method.name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Biaya Pembayaran</p>
                  <p className="font-medium">{formatCurrency(invoice.payment.fee)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Reference ID</p>
                  <p className="font-mono text-sm">{invoice.payment.referenceId}</p>
                </div>
              </>
            )}
            {invoice.paidAt && (
              <div>
                <p className="text-muted-foreground text-sm">Paid At</p>
                <p className="font-medium">{formatDate(invoice.paidAt)}</p>
              </div>
            )}
            {refund && (
              <div className="border-destructive/30 bg-destructive/5 rounded-lg border p-3 md:col-span-2">
                <p className="text-destructive font-medium">
                  Refund {refund.type === 'FULL' ? 'Penuh' : 'Sebagian'} ·{' '}
                  {formatCurrency(refund.amount)}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">Alasan: {refund.reason}</p>
                <p className="text-muted-foreground text-xs">
                  Dicatat {dayjs(refund.refundedAt).format('DD MMM YYYY HH:mm')}
                </p>
              </div>
            )}
            {invoice.expiresAt && invoice.status === 'PENDING' && (
              <div>
                <p className="text-muted-foreground text-sm">Expires At</p>
                <p className="font-medium">{formatDate(invoice.expiresAt)}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timestamps */}
      <div className="border-t pt-4">
        <div className="text-muted-foreground grid gap-2 text-xs">
          <p>Dibuat: {dayjs(transaction.createdAt).format('DD MMM YYYY HH:mm')}</p>
          <p>Diperbarui: {dayjs(transaction.updatedAt).format('DD MMM YYYY HH:mm')}</p>
        </div>
      </div>
    </div>
  );
};

export default MembershipTransactionTable;

const SuspendMembershipDialog = ({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  dialogId,
  onSubmit
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  dialogId: string;
  onSubmit: (reason: string, endDate?: string | null) => void;
}) => {
  const [localOpen, setLocalOpen] = React.useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [reason, setReason] = React.useState('');
  const [endDate, setEndDate] = React.useState<Date | null | undefined>(undefined);

  function handleSubmit() {
    if (!reason.trim()) return;
    onSubmit(reason.trim(), endDate ? endDate.toISOString() : undefined);
    setOpen(false);
    setReason('');
    setEndDate(undefined);
  }

  return (
    <ManagedDialog id={`suspend-membership-${dialogId}`} open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          <Button size="sm" variant="outline">
            Tangguhkan Sementara
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tangguhkan Membership Sementara</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="mb-1 text-sm font-medium">Alasan penangguhan</p>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: permintaan pelanggan"
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Batas penangguhan (opsional)</p>
            <DatePickerInput value={endDate ?? null} onValueChange={setEndDate} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSubmit} disabled={!reason.trim()}>
              Tangguhkan Sementara
            </Button>
          </div>
        </div>
      </DialogContent>
    </ManagedDialog>
  );
};

const TerminateAndRefundMembershipDialog = ({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  dialogId,
  invoiceTotal,
  onSubmit
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  dialogId: string;
  invoiceTotal: number;
  onSubmit: (payload: {
    reason: string;
    refundType: 'FULL' | 'PARTIAL';
    refundAmount?: number;
  }) => void;
}) => {
  const [localOpen, setLocalOpen] = React.useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [reason, setReason] = React.useState('');
  const [refundType, setRefundType] = React.useState<'FULL' | 'PARTIAL'>('FULL');
  const [refundAmount, setRefundAmount] = React.useState('');

  const partialAmount = Number(refundAmount);
  const isValid =
    reason.trim().length >= 3 &&
    (refundType === 'FULL' ||
      (Number.isInteger(partialAmount) && partialAmount > 0 && partialAmount <= invoiceTotal));

  function handleSubmit() {
    if (!isValid) return;
    onSubmit({
      reason: reason.trim(),
      refundType,
      refundAmount: refundType === 'PARTIAL' ? partialAmount : undefined
    });
    setOpen(false);
    setReason('');
    setRefundType('FULL');
    setRefundAmount('');
  }

  return (
    <ManagedDialog
      id={`terminate-refund-membership-${dialogId}`}
      open={open}
      onOpenChange={setOpen}
    >
      {!hideTrigger && (
        <DialogTrigger asChild>
          <Button size="sm" variant="secondaryDanger">
            Hentikan & Refund
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Hentikan Membership & Refund</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="border-destructive/30 bg-destructive/5 rounded-lg border p-3 text-sm">
            <p className="font-medium">Tindakan ini bersifat permanen.</p>
            <p className="text-muted-foreground mt-1">
              Membership tidak dapat diaktifkan kembali. Pastikan dana sudah dikembalikan kepada
              pelanggan karena sistem akan mencatat refund sebagai selesai.
            </p>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Jenis refund</p>
            <Select
              value={refundType}
              onValueChange={(value) => setRefundType(value as 'FULL' | 'PARTIAL')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FULL">Refund penuh ({formatCurrency(invoiceTotal)})</SelectItem>
                <SelectItem value="PARTIAL">Refund sebagian</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {refundType === 'PARTIAL' && (
            <div>
              <p className="mb-1 text-sm font-medium">Nominal refund</p>
              <Input
                type="number"
                min={1}
                max={invoiceTotal}
                step={1}
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
                placeholder={`Maksimal ${formatCurrency(invoiceTotal)}`}
              />
              {partialAmount > invoiceTotal && (
                <p className="text-destructive mt-1 text-xs">
                  Nominal tidak boleh melebihi total pembayaran.
                </p>
              )}
            </div>
          )}
          <div>
            <p className="mb-1 text-sm font-medium">Alasan penghentian dan refund</p>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Contoh: refund atas permintaan pelanggan"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleSubmit} disabled={!isValid}>
              Hentikan & Catat Refund
            </Button>
          </div>
        </div>
      </DialogContent>
    </ManagedDialog>
  );
};
