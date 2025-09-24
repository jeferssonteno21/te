/* pix-qrcode.js */
(() => {
  'use strict';

  /* ============ CONFIG DO SEU PIX (EDITE AQUI) ============ */
  // Troque pela SUA chave PIX real (email/CPF/CNPJ/telefone/EVP).
  const PIX_KEY        = '3ab9ef62-0437-402e-b262-48cec4d4e847';
  const MERCHANT_NAME  = 'MercadoPago';   // máx 25 chars, evite acentos
  const MERCHANT_CITY  = 'SaoPaulo';          // máx 15 chars, evite acentos
  const PIX_DESCRIPTION= 'Pedido SEDEX';    // opcional (máx ~50 no campo MAI-02)
  const FIXED_CENTS    = 2830;              // 2830 = R$ 28,30
  const EXP_MINUTES    = 5;                 // validade visual do modal
  /* ======================================================== */

  const byId = (id) => document.getElementById(id);
  const formatCurrency = (cents) =>
    'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Helpers PIX/EMV
  function tlv(id, value) { const len = String(value.length).padStart(2, '0'); return id + len + value; }
  function crc16(str) {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  function buildPixCopyPaste({ pixKey, amount, merchantName, merchantCity, txid = 'SDX' + Date.now(), description = '' }) {
    const gui = 'br.gov.bcb.pix';                    // GUI
    let mai = tlv('00', gui) + tlv('01', pixKey);    // 26-00 + 26-01
    if (description) mai += tlv('02', description.substring(0, 50)); // 26-02 (opcional)
    mai = tlv('26', mai);

    const payload =
      tlv('00', '01') +        // Payload Format Indicator
      tlv('01', '11') +        // Point of Initiation Method: 11 = ESTÁTICO
      mai +
      tlv('52', '0000') +      // MCC default
      tlv('53', '986') +       // Moeda BRL
      (amount ? tlv('54', amount) : '') + // Valor "NNN.NN" (ponto)
      tlv('58', 'BR') +        // País
      tlv('59', merchantName.substring(0, 25)) +
      tlv('60', merchantCity.substring(0, 15)) +
      tlv('62', tlv('05', txid.substring(0, 25))) + // Additional Data (TXID)
      '6304';                  // CRC template

    const crc = crc16(payload);
    return payload + crc;
  }

  // Modal e QR
  function showPixModal({ emv, cents }) {
    const modal = byId('pix-modal');
    const qrBox = byId('qrcode');
    const codeInput = byId('pix-code-input');
    const valorEl = byId('pix-valor');
    const expEl = byId('modal-expiration');

    if (!modal) return console.warn('[PIX] Modal #pix-modal não encontrado.');

    // Preenche campos
    if (codeInput) codeInput.value = emv;
    if (valorEl) valorEl.textContent = formatCurrency(cents);

    // Vencimento visual
    if (expEl) {
      const expDate = new Date(Date.now() + EXP_MINUTES * 60 * 1000);
      expEl.textContent = expDate
        .toLocaleString('pt-BR', {
          day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        })
        .replace(',', '');
    }

    // Renderiza QR (biblioteca já está carregada via CDN no HTML)
    if (qrBox) {
      qrBox.innerHTML = '';
      if (window.QRCode) {
        new QRCode(qrBox, {
          text: emv,
          width: 184,
          height: 184,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } else {
        const warn = document.createElement('div');
        warn.style.color = '#ef4444';
        warn.style.fontSize = '12px';
        warn.textContent = 'Aviso: biblioteca de QR não carregou. Use o Copia e Cola.';
        qrBox.appendChild(warn);
      }
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function wireModalControls() {
    const modal = byId('pix-modal');
    const closeBtn = byId('pix-modal-close');
    const copyBtn = byId('copy-button');
    const codeInput = byId('pix-code-input');
    const close = () => { modal?.classList.add('hidden'); modal?.classList.remove('flex'); };
    modal?.addEventListener('click', (e) => { if (e.target === modal) close(); });
    closeBtn?.addEventListener('click', close);
    copyBtn?.addEventListener('click', () => {
      const text = codeInput?.value || '';
      if (!text) return;
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => {
          const old = copyBtn.textContent;
          copyBtn.textContent = 'Copiado!';
          setTimeout(() => (copyBtn.textContent = old), 1500);
        });
      } else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.focus(); ta.select();
        try { document.execCommand('copy'); } catch {}
        document.body.removeChild(ta);
      }
    });
  }

  function wireCpfMask() {
    const docInput = byId('document');
    if (!docInput) return;
    docInput.addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '');
      if (v.length > 9) {
        v = v.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/, '$1.$2.$3-$4');
      } else if (v.length > 6) {
        v = v.replace(/(\d{3})(\d{3})(\d{0,3})/, '$1.$2.$3');
      } else if (v.length > 3) {
        v = v.replace(/(\d{3})(\d{0,3})/, '$1.$2');
      }
      e.target.value = v;
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const totalEl = byId('total-price');
    if (totalEl) totalEl.textContent = formatCurrency(FIXED_CENTS);

    wireModalControls();
    wireCpfMask();

    const form = byId('payment-form');
    if (!form) {
      console.warn('[PIX] Formulário #payment-form não encontrado.');
      return;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.checkValidity?.()) { form.reportValidity?.(); return; }

      const amountBRL = (FIXED_CENTS / 100).toFixed(2); // "28.30"
      const emv = buildPixCopyPaste({
        pixKey: PIX_KEY,
        amount: amountBRL,
        merchantName: MERCHANT_NAME,
        merchantCity: MERCHANT_CITY,
        txid: 'SDX' + Date.now(),
        description: PIX_DESCRIPTION
      });

      showPixModal({ emv, cents: FIXED_CENTS });
    });
  });
})();
