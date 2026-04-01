import { createApp } from 'vue'
import { createPinia } from 'pinia'
import CarmentisConnectPlugin from '@cmts-dev/carmentis-desk-connect-vuejs'
import '@cmts-dev/carmentis-desk-connect-vuejs/style.css'
import App from './App.vue'

const app = createApp(App)
app.use(createPinia())
app.use(CarmentisConnectPlugin)
app.mount('#app')
