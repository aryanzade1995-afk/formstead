import type { CapacitorConfig } from '@capacitor/cli'

const usb = process.env.FORMSTEAD_ANDROID_USB === '1'
const config: CapacitorConfig = {
  appId: usb ? 'app.formstead.mobile.usb' : 'app.formstead.mobile',
  appName: 'Formstead',
  webDir: 'dist',
  server: usb
    ? { url: 'http://127.0.0.1:8787', cleartext: true, appStartPath: '/workspace' }
    : { hostname: 'brickpilot-v7jf.onrender.com', appStartPath: '/workspace' },
  plugins: {
    SystemBars: { insetsHandling: 'native', style: 'LIGHT' },
  },
}

export default config
