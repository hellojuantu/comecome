<script setup>
import { RouterView } from 'vue-router'
import AppContainer from './components/AppContainer.vue'
import AppProvider from './components/AppProvider/index.vue'
</script>

<template>
  <AppProvider>
    <AppContainer>
      <RouterView />
    </AppContainer>
  </AppProvider>
</template>
