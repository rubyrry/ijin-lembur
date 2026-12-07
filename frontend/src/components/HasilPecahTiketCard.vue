<template>
  <div v-if="items.length > 0" class="kartu hasil-pecah">
    <div class="hasil-pecah-head">
      <div>
        <strong>{{ items.length }} Tiket Berhasil Dibuat</strong>
        <p class="ket" style="margin: 2px 0 0">
          Peserta dibagi otomatis sesuai jalur atasan masing-masing. Bagikan tiap tiket ke atasan tujuannya.
        </p>
      </div>
      <button type="button" class="tautan-kecil" @click="$emit('tutup')">Tutup</button>
    </div>

    <div v-for="t in items" :key="t.tiket" class="hasil-pecah-item">
      <div class="hasil-pecah-top">
        <span class="nomor">{{ t.tiket }}</span>
        <span class="badge" :class="t.tanpa_approver ? 'badge-menunggu' : 'badge-netral'">
          {{ t.tanpa_approver ? "Tanpa Atasan" : t.status_label }}
        </span>
      </div>
      <div class="ket">
        {{ t.jumlah_karyawan }} karyawan
        <template v-if="t.auto_acc_count > 0">
          · {{ t.auto_acc_count }} disetujui otomatis (Anda atasan)
        </template>
      </div>
      <div v-if="t.peringatan_atasan && t.tanpa_approver" class="ket" style="color: var(--status-warn-text)">
        {{ t.peringatan_atasan }}
      </div>
      <div class="hasil-pecah-aksi">
        <button
          v-if="t.wa_url"
          type="button"
          class="btn btn-wa"
          @click="bukaWa(t.wa_url)"
        >
          <Icon name="whatsapp" style="width: 18px; height: 18px" />
          Bagikan ke {{ t.penerima_label || "Atasan" }} via WhatsApp
        </button>
        <router-link
          class="btn btn-arus"
          :to="{ name: 'tracking-detail', params: { jenis, tiket: t.tiket } }"
        >
          Lihat Status Tiket
          <Icon name="external-link" size="sm" />
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from "@/components/Icons.vue";

export interface ItemHasilPecah {
  tiket: string;
  status: string;
  status_label: string;
  jumlah_karyawan: number;
  auto_acc_count: number;
  penerima_label: string;
  tanpa_approver: boolean;
  peringatan_atasan: string;
  wa_url: string;
}

defineProps<{
  jenis: "ijin" | "lembur";
  items: ItemHasilPecah[];
}>();

defineEmits<{ (e: "tutup"): void }>();

function bukaWa(url: string) {
  window.open(url, "_blank", "noopener");
}
</script>

<style scoped>
.hasil-pecah {
  border-color: var(--brand-primary);
  margin-bottom: 14px;
}
.hasil-pecah-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.hasil-pecah-item {
  padding: 10px 12px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
}
.hasil-pecah-item + .hasil-pecah-item {
  margin-top: 10px;
}
.hasil-pecah-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}
.hasil-pecah-aksi {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
</style>
