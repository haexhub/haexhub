<script setup lang="ts">
import { NO_ROOM_ID } from '~/lib/ha/types'

const { t } = useI18n()
const { rooms, ready, showAll, registryError } = useHome()
const { status } = useHaConnection()
const { toggle } = useEntityControl()

/** While the connection is lost every shown state may be out of date and no control is offered (FR-012). */
const stale = computed(() => status.value === 'reconnecting')
const roomTitle = (id: string, name: string) => (id === NO_ROOM_ID ? t('dashboard.noRoom') : name)
</script>

<template>
  <div class="flex flex-col gap-4 p-4">
    <div class="flex flex-col gap-2" data-testid="banner">
      <ShadcnAlert v-if="stale" variant="warning">{{ t('connection.lost') }}</ShadcnAlert>
      <ShadcnAlert v-if="registryError" variant="warning">{{ t('connection.registryError') }}</ShadcnAlert>
    </div>

    <div class="flex items-center gap-2" data-testid="show-all">
      <ShadcnSwitch id="show-all" v-model="showAll" />
      <ShadcnLabel for="show-all">{{ t('dashboard.showAll') }}</ShadcnLabel>
    </div>

    <div v-if="!ready" class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <ShadcnSkeleton v-for="n in 3" :key="n" class="h-32 w-full" />
    </div>
    <p v-else-if="rooms.length === 0" data-testid="empty" class="text-sm text-muted-foreground">
      {{ t('dashboard.empty') }}
    </p>
    <div v-else class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      <UiRoomCard
        v-for="room in rooms"
        :key="room.id"
        :title="roomTitle(room.id, room.name)"
        :count="room.entities.length"
      >
        <UiEntityTile
          v-for="entity in room.entities"
          :key="entity.entityId"
          :name="entity.name"
          :state="entity.state"
          :status="entity.status"
          :operable="entity.operable && !stale"
          :on="entity.state === 'on'"
          :stale="stale"
          @toggle="toggle(entity.entityId)"
        />
      </UiRoomCard>
    </div>
  </div>
</template>
