<script setup lang="ts">
import { ref, computed } from 'vue'
import axios from 'axios'
import { CarmentisAuthPopup, CarmentisJsonRpcPopup } from '@cmts-dev/carmentis-desk-connect-vuejs'
import type { JsonRpcSuccessResponse } from '@cmts-dev/carmentis-sdk-json-rpc'


const relayUrl = ref('https://relay.testnet.carmentis.io')
const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:3000/api'

// ── Form fields ──────────────────────────────────────────────────────────────
const firstname = ref('John')
const lastname = ref('Doe')
const email = ref('john.doe@gmail.com')
const fi_vc_recipient = ref('')
const fi_vc_reason = ref('')
const fi_vc_sha256 = ref('')

// ── Wallet auth state ─────────────────────────────────────────────────────────
const challenge = ref('')
const walletPublicKey = ref('')
const authPopupVisible = ref(false)
const authenticated = ref(false)
const authError = ref('')

// ── Format selector ───────────────────────────────────────────────────────────
type CredentialFormat = 'sd-jwt' | 'sd-jwt-vc'
const credentialFormat = ref<CredentialFormat>('sd-jwt-vc')

// ── Credential state ──────────────────────────────────────────────────────────
const credential = ref('')
const credentialFormat_issued = ref<CredentialFormat | ''>('')
const credentialError = ref('')
const issuing = ref(false)

// ── Verify state ──────────────────────────────────────────────────────────────
const credentialToVerify = ref('')
const verifyResult = ref<{ valid: boolean; payload?: Record<string, unknown>; error?: string } | null>(null)
const verifying = ref(false)

// ── Derived ───────────────────────────────────────────────────────────────────
const formValid = computed(() => firstname.value && lastname.value && email.value)

// ── Auth flow ─────────────────────────────────────────────────────────────────
async function startAuth() {
  authError.value = ''
  try {
    const { data } = await axios.get<{ challenge: string }>(`${API_BASE}/challenge`)
    challenge.value = data.challenge
    authPopupVisible.value = true
  } catch {
    authError.value = 'Failed to fetch challenge from server'
  }
}

function onAuthResponse(response: JsonRpcSuccessResponse) {
  authPopupVisible.value = false
  const result = response.result as Record<string, unknown>
  // The wallet returns its public key (hex) and a signature
  const pubKey =
    (result?.publicKey as string) ??
    (result?.hexPublicKey as string) ??
    (result?.walletPublicKey as string) ??
    JSON.stringify(result)
  walletPublicKey.value = pubKey
  authenticated.value = true
}

function onAuthError(err: Error) {
  authPopupVisible.value = false
  authError.value = `Wallet authentication failed: ${err.message}`
}

// ── Credential issuance ───────────────────────────────────────────────────────
async function issueCredential() {
  credential.value = ''
  credentialError.value = ''
  issuing.value = true
  try {
    const { data } = await axios.post<{ credential: string; format: CredentialFormat }>(
      `${API_BASE}/credential`,
      {
        firstname: firstname.value,
        lastname: lastname.value,
        email: email.value,
        fi_vc_recipient: fi_vc_recipient.value || undefined,
        fi_vc_reason: fi_vc_reason.value || undefined,
        fi_vc_sha256: fi_vc_sha256.value || undefined,
        walletPublicKey: walletPublicKey.value,
        challenge: challenge.value,
        format: credentialFormat.value,
      },
    )
    credential.value = data.credential
    credentialFormat_issued.value = data.format
    credentialToVerify.value = data.credential
  } catch (err) {
    const msg = axios.isAxiosError(err) ? err.response?.data?.message ?? err.message : String(err)
    credentialError.value = `Issuance failed: ${msg}`
  } finally {
    issuing.value = false
  }
}

// ── Verification ──────────────────────────────────────────────────────────────
async function verifyCredential() {
  verifyResult.value = null
  verifying.value = true
  try {
    const { data } = await axios.post(`${API_BASE}/verify`, {
      credential: credentialToVerify.value,
    })
    verifyResult.value = data as typeof verifyResult.value
  } catch (err) {
    const msg = axios.isAxiosError(err) ? err.response?.data?.message ?? err.message : String(err)
    verifyResult.value = { valid: false, error: msg }
  } finally {
    verifying.value = false
  }
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text)
}
</script>

<template>
  <div class="app">
    <header class="header">
      <h1>Carmentis VC Issuer Demo</h1>
      <p class="subtitle">Issue SD-JWT verifiable credentials bound to your Carmentis wallet</p>
    </header>

    <main class="container">
      <!-- ─── Step 1: Fill the form ────────────────────────────────────────── -->
      <section class="card">
        <h2 class="step-title"><span class="step-badge">1</span> Identity information</h2>

        <div class="form-grid">
          <div class="field">
            <label>First name <span class="required">*</span></label>
            <input v-model="firstname" type="text" placeholder="Jane" />
          </div>
          <div class="field">
            <label>Last name <span class="required">*</span></label>
            <input v-model="lastname" type="text" placeholder="Doe" />
          </div>
          <div class="field full">
            <label>Email <span class="required">*</span></label>
            <input v-model="email" type="email" placeholder="jane@example.com" />
          </div>
          <div class="field full">
            <label>fi_vc_recipient <span class="optional">(optional)</span></label>
            <input v-model="fi_vc_recipient" type="text" placeholder="Recipient identifier" />
          </div>
          <div class="field full">
            <label>fi_vc_reason <span class="optional">(optional)</span></label>
            <input v-model="fi_vc_reason" type="text" placeholder="Reason for issuance" />
          </div>
          <div class="field full">
            <label>fi_vc_sha256 <span class="optional">(optional)</span></label>
            <input v-model="fi_vc_sha256" type="text" placeholder="SHA-256 hash" />
          </div>
        </div>
      </section>

      <!-- ─── Step 2: Authenticate wallet ─────────────────────────────────── -->
      <section class="card">
        <h2 class="step-title"><span class="step-badge">2</span> Authenticate your wallet</h2>
        <p class="hint">Connect your Carmentis Desk wallet to prove ownership of your public key.</p>

        <div v-if="authenticated" class="auth-success">
          <span class="icon">✓</span> Wallet authenticated
          <div class="pubkey">{{ walletPublicKey.slice(0, 40) }}…</div>
        </div>

        <button
          class="btn btn-primary"
          :disabled="!formValid"
          @click="startAuth"
        >
          {{ authenticated ? 'Re-authenticate wallet' : 'Authenticate with Carmentis Desk' }}
        </button>
        <div v-if="!formValid" class="hint warn">Fill the required fields first.</div>
        <div v-if="authError" class="error">{{ authError }}</div>
      </section>

      <!-- ─── Step 3: Issue credential ─────────────────────────────────────── -->
      <section class="card">
        <h2 class="step-title"><span class="step-badge">3</span> Issue SD-JWT credential</h2>

        <div class="format-selector">
          <label class="format-label">Credential format</label>
          <div class="format-toggle">
            <button
              class="format-btn"
              :class="{ active: credentialFormat === 'sd-jwt-vc' }"
              @click="credentialFormat = 'sd-jwt-vc'"
            >
              SD-JWT-VC <span class="format-desc">(W3C VC spec)</span>
            </button>
            <button
              class="format-btn"
              :class="{ active: credentialFormat === 'sd-jwt' }"
              @click="credentialFormat = 'sd-jwt'"
            >
              SD-JWT <span class="format-desc">(flat claims)</span>
            </button>
          </div>
        </div>

        <button
          class="btn btn-success"
          :disabled="!authenticated || !formValid || issuing"
          @click="issueCredential"
        >
          {{ issuing ? 'Issuing…' : 'Issue credential' }}
        </button>

        <div v-if="credentialError" class="error">{{ credentialError }}</div>

        <div v-if="credential" class="credential-box">
          <div class="credential-header">
            <span>{{ credentialFormat_issued === 'sd-jwt-vc' ? 'SD-JWT-VC (W3C VC)' : 'SD-JWT (flat)' }} credential</span>
            <button class="btn-copy" @click="copyToClipboard(credential)">Copy</button>
          </div>
          <pre class="credential-text">{{ credential }}</pre>
        </div>
      </section>

      <!-- ─── Step 4: Verify ────────────────────────────────────────────────── -->
      <section class="card">
        <h2 class="step-title"><span class="step-badge">4</span> Verify a credential</h2>

        <div class="field">
          <label>SD-JWT credential string</label>
          <textarea
            v-model="credentialToVerify"
            rows="4"
            placeholder="Paste an SD-JWT credential here…"
          />
        </div>

        <button
          class="btn btn-secondary"
          :disabled="!credentialToVerify || verifying"
          @click="verifyCredential"
        >
          {{ verifying ? 'Verifying…' : 'Verify' }}
        </button>

        <div v-if="verifyResult" class="verify-result" :class="verifyResult.valid ? 'valid' : 'invalid'">
          <div class="verify-status">
            {{ verifyResult.valid ? '✓ Credential is valid' : '✗ Credential is invalid' }}
          </div>
          <div v-if="verifyResult.error" class="error">{{ verifyResult.error }}</div>
          <pre v-if="verifyResult.payload" class="payload-json">{{ JSON.stringify(verifyResult.payload, null, 2) }}</pre>
        </div>
      </section>
    </main>

    <!-- ─── Carmentis Auth Popup ─────────────────────────────────────────────── -->
    <CarmentisJsonRpcPopup
      v-if="authPopupVisible"
      :visible="authPopupVisible"
      :relay-url="relayUrl"
      :request="{
        jsonrpc: '2.0',
        id: 1,
        method: 'wr-auth-pk',
        params: { base64EncodedChallenge: challenge },
      }"
      title="Authenticate with Carmentis Desk"
      @disconnected="authPopupVisible = false"
      @close-requested="authPopupVisible = false"
      @response="onAuthResponse"
      @error="onAuthError"
    />
  </div>
</template>

<style scoped>
*, *::before, *::after { box-sizing: border-box; }

.app {
  font-family: 'Inter', system-ui, sans-serif;
  min-height: 100vh;
  background: #f0f2f5;
  color: #1a1a2e;
}

.header {
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
  color: white;
  padding: 2rem;
  text-align: center;
}
.header h1 { margin: 0 0 0.5rem; font-size: 1.8rem; }
.subtitle { margin: 0; opacity: 0.75; font-size: 0.95rem; }

.container {
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.card {
  background: white;
  border-radius: 12px;
  padding: 1.5rem;
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
}

.step-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0 0 1rem;
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.step-badge {
  background: #1a1a2e;
  color: white;
  border-radius: 50%;
  width: 1.6rem;
  height: 1.6rem;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8rem;
  flex-shrink: 0;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}
.field { display: flex; flex-direction: column; gap: 0.3rem; }
.field.full { grid-column: 1 / -1; }
label { font-size: 0.85rem; font-weight: 500; color: #444; }
.required { color: #e74c3c; }
.optional { color: #999; font-weight: 400; }
input, textarea {
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 0.55rem 0.75rem;
  font-size: 0.9rem;
  outline: none;
  transition: border-color 0.2s;
  font-family: inherit;
  width: 100%;
  resize: vertical;
}
input:focus, textarea:focus { border-color: #1a1a2e; }

.hint { font-size: 0.85rem; color: #666; margin: 0 0 0.8rem; }
.hint.warn { color: #e67e22; margin: 0.4rem 0 0; }
.error { color: #e74c3c; font-size: 0.85rem; margin-top: 0.5rem; }

.btn {
  padding: 0.6rem 1.4rem;
  border: none;
  border-radius: 8px;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s, transform 0.1s;
}
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn:not(:disabled):active { transform: scale(0.98); }
.btn-primary { background: #1a1a2e; color: white; }
.btn-primary:not(:disabled):hover { background: #16213e; }
.btn-success { background: #27ae60; color: white; }
.btn-success:not(:disabled):hover { background: #219a52; }
.btn-secondary { background: #2980b9; color: white; }
.btn-secondary:not(:disabled):hover { background: #2471a3; }

.auth-success {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  background: #eafaf1;
  border: 1px solid #a9dfbf;
  border-radius: 8px;
  padding: 0.75rem 1rem;
  margin-bottom: 1rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: #27ae60;
}
.icon { font-size: 1rem; }
.pubkey {
  font-family: monospace;
  font-size: 0.75rem;
  color: #555;
  word-break: break-all;
}

.credential-box {
  margin-top: 1rem;
  border: 1px solid #ddd;
  border-radius: 8px;
  overflow: hidden;
}
.credential-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #f5f5f5;
  padding: 0.5rem 0.8rem;
  font-size: 0.85rem;
  font-weight: 600;
}
.btn-copy {
  background: none;
  border: 1px solid #ccc;
  border-radius: 4px;
  padding: 0.2rem 0.6rem;
  font-size: 0.8rem;
  cursor: pointer;
}
.btn-copy:hover { background: #eee; }

.format-selector { margin-bottom: 1rem; }
.format-label { font-size: 0.85rem; font-weight: 500; color: #444; display: block; margin-bottom: 0.4rem; }
.format-toggle {
  display: inline-flex;
  border: 1px solid #ddd;
  border-radius: 8px;
  overflow: hidden;
}
.format-btn {
  padding: 0.45rem 1rem;
  border: none;
  background: #f5f5f5;
  font-size: 0.85rem;
  cursor: pointer;
  color: #555;
  transition: background 0.15s, color 0.15s;
}
.format-btn:not(:last-child) { border-right: 1px solid #ddd; }
.format-btn.active { background: #1a1a2e; color: white; }
.format-btn:not(.active):hover { background: #eaeaea; }
.format-desc { font-size: 0.75rem; opacity: 0.75; }
.credential-text {
  margin: 0;
  padding: 0.75rem;
  font-size: 0.72rem;
  word-break: break-all;
  white-space: pre-wrap;
  background: #fafafa;
  max-height: 180px;
  overflow-y: auto;
}

.verify-result {
  margin-top: 1rem;
  border-radius: 8px;
  padding: 1rem;
  border: 1px solid transparent;
}
.verify-result.valid { background: #eafaf1; border-color: #a9dfbf; }
.verify-result.invalid { background: #fdf2f2; border-color: #f1aeb5; }
.verify-status { font-weight: 700; margin-bottom: 0.5rem; }
.valid .verify-status { color: #27ae60; }
.invalid .verify-status { color: #e74c3c; }
.payload-json {
  margin: 0.5rem 0 0;
  font-size: 0.8rem;
  background: rgba(0,0,0,0.03);
  border-radius: 6px;
  padding: 0.75rem;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
