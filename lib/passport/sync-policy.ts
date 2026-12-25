export type LumaEventStatus = 'active' | 'canceled'

export function mergePassportSyncEventStatus (
  existingStatus: LumaEventStatus | null | undefined,
  incomingStatus: LumaEventStatus
): LumaEventStatus {
  return existingStatus === 'canceled' ? 'canceled' : incomingStatus
}

export function mergePassportSyncCheckIn (
  existingCheckedInAt: Date | null,
  incomingCheckedInAt: Date | null
): Date | null {
  return incomingCheckedInAt ?? existingCheckedInAt
}
