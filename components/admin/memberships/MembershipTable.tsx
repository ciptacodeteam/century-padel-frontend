'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { STATUS_BADGE_VARIANT, STATUS_MAP } from '@/lib/constants';
import { MEMBERSHIP_TYPE_LABEL } from '@/lib/membership-eligibility';
import { hasCreatePermission, hasEditPermission } from '@/lib/utils';
import { adminMembershipsQueryOptions } from '@/queries/admin/membership';
import { adminProfileQueryOptions } from '@/queries/admin/auth';
import type { Membership } from '@/types/model';
import { IconPencil, IconPlus, IconEye } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useMemo } from 'react';

const MembershipTable = () => {
  const colHelper = createColumnHelper<Membership>();
  const { data: me } = useQuery(adminProfileQueryOptions);

  const columns = useMemo(
    () => [
      colHelper.accessor('name', {
        header: 'Nama Membership',
        cell: (info) => info.getValue()
      }),
      colHelper.accessor('description', {
        header: 'Deskripsi',
        cell: (info) => <p className="line-clamp-2">{info.getValue() || '-'}</p>,
        meta: {
          width: 300
        }
      }),
      colHelper.accessor('type', {
        header: 'Tipe Jam',
        cell: (info) => MEMBERSHIP_TYPE_LABEL[info.getValue() ?? 'ALL_HOUR'],
        meta: { width: 180 }
      }),
      colHelper.accessor('duration', {
        header: 'Durasi (hari)',
        cell: (info) => info.getValue() + ' hari',
        meta: { width: 150 }
      }),
      colHelper.accessor('scheduleVisibilityMonths', {
        header: 'Visibilitas Jadwal',
        cell: (info) => (info.getValue() ?? 1) + ' bulan',
        meta: { width: 160 }
      }),
      colHelper.accessor('sessions', {
        header: 'Jam',
        cell: (info) => info.getValue() + ' jam',
        meta: { width: 100 }
      }),
      colHelper.accessor('sequence', {
        header: 'Urutan',
        cell: (info) => info.getValue(),
        meta: {
          width: 100
        }
      }),
      colHelper.accessor('isPublic', {
        header: 'Visibilitas',
        cell: (info) => (
          <Badge variant="outline">{info.getValue() === false ? 'Hanya admin' : 'Publik'}</Badge>
        )
      }),
      colHelper.accessor('isActive', {
        header: 'Status',
        cell: (info) => (
          <Badge variant={STATUS_BADGE_VARIANT[Number(info.getValue())]}>
            {STATUS_MAP[Number(info.getValue())]}
          </Badge>
        )
      }),
      colHelper.accessor('createdAt', {
        header: 'Dibuat Pada',
        cell: (info) => dayjs(info.getValue()).format('DD/MM/YYYY HH:mm')
      }),
      colHelper.display({
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Link href={`/admin/kelola-membership/${row.original.id}`} prefetch>
              <Button size="icon" variant="lightInfo">
                {hasEditPermission(me?.role) ? <IconPencil /> : <IconEye />}
              </Button>
            </Link>
          </div>
        )
      })
    ],
    [colHelper, me?.role]
  );

  const { data, isPending } = useQuery(adminMembershipsQueryOptions);

  return (
    <Tabs defaultValue="active">
      <TabsList>
        <TabsTrigger value="active">Aktif</TabsTrigger>
        <TabsTrigger value="inactive">Tidak Aktif</TabsTrigger>
      </TabsList>
      {(['active', 'inactive'] as const).map((status) => (
        <TabsContent key={status} value={status}>
          <DataTable
            loading={isPending}
            data={(data || []).filter(
              (membership) => membership.isActive === (status === 'active')
            )}
            columns={columns}
            enableRowSelection={false}
            addButton={
              hasCreatePermission(me?.role) ? (
                <Link href="/admin/kelola-membership/tambah" prefetch>
                  <Button>
                    <IconPlus />
                    Tambah
                  </Button>
                </Link>
              ) : undefined
            }
          />
        </TabsContent>
      ))}
    </Tabs>
  );
};
export default MembershipTable;
