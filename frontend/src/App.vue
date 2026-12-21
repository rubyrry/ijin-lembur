<template>
  <AppToast />
  <ActionStatusModal />
  <router-view />
</template>

<script setup lang="ts">
import AppToast from "@/components/AppToast.vue";
import ActionStatusModal from "@/components/ActionStatusModal.vue";
</script>
