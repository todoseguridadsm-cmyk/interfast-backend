import { useState, useEffect } from 'react';
import axios from 'axios';
import { FileText, CheckCircle, Clock, AlertCircle, MessageCircle, Play, Download, Trash2, Landmark, RotateCcw, CreditCard, UserCheck, Search, X, User, XCircle } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export default function InvoicesList() {
  const [invoices, setInvoices] = useState([]);
  const [massStatus, setMassStatus] = useState(null);
  const [isMassSending, setIsMassSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedInvoices, setSelectedInvoices] = useState([]);
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [payModal, setPayModal] = useState({ show: false, inv: null, amount: '' });
  const [singleModal, setSingleModal] = useState({
    show: false,
    clientId: '',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    searchQuery: ''
  });
  const [availableClients, setAvailableClients] = useState([]);
  const [loadingClients, setLoadingClients] = useState(false);

  const fetchInvoices = async () => {
    try {
      const res = await axios.get('https://interfast-backend-95ww.onrender.com/api/invoices');
      setInvoices(res.data);
    } catch (error) {
      console.error(error);
    }
  };

  const handleOpenSingleModal = async () => {
    setSingleModal({
      show: true,
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
      searchQuery: '',
      clientId: ''
    });
    if (availableClients.length === 0) {
      setLoadingClients(true);
      try {
        const res = await axios.get('https://interfast-backend-95ww.onrender.com/api/clients');
        const list = Array.isArray(res.data) ? res.data : (res.data?.clients || []);
        setAvailableClients(list);
      } catch (err) {
        console.error('Error cargando clientes:', err);
      } finally {
        setLoadingClients(false);
      }
    }
  };

  const handleGenerateSingle = async (e) => {
    e.preventDefault();
    if (!singleModal.clientId) {
      alert('Por favor selecciona un cliente');
      return;
    }
    const selectedClient = availableClients.find(c => c.id === parseInt(singleModal.clientId));
    if (!selectedClient) return;

    if (!window.confirm(`¿Confirmar generar la deuda del período ${singleModal.month}/${singleModal.year} para ${selectedClient.name}?`)) return;

    setLoading(true);
    try {
      const res = await axios.post('https://interfast-backend-95ww.onrender.com/api/invoices/generate', {
        clientId: singleModal.clientId,
        month: singleModal.month,
        year: singleModal.year
      });
      alert(res.data.message);
      setSingleModal(prev => ({ ...prev, show: false }));
      setSearchTerm(selectedClient.name);
      fetchInvoices();
    } catch (error) {
      console.error(error);
      alert('Error al generar factura: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSendWhatsAppReceipt = async (id) => {
    if (!window.confirm('¿Enviar comprobante por WhatsApp al cliente manualmente?')) return;
    setLoading(true);
    try {
      const res = await axios.post(`https://interfast-backend-95ww.onrender.com/api/invoices/${id}/send-receipt`);
      alert(res.data.message);
    } catch (err) {
      alert(err.response?.data?.error || 'Error enviando WhatsApp');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();

    // Comprobar si hay una difusión activa en curso
    const checkActiveMassSend = async () => {
      try {
        const statusRes = await axios.get('https://interfast-backend-95ww.onrender.com/api/invoices/mass-reminder/status');
        if (statusRes.data && statusRes.data.isSending) {
          setIsMassSending(true);
          setMassStatus(`Difusión en progreso: ${statusRes.data.sent} de ${statusRes.data.total} enviados...`);
          
          const pollInterval = setInterval(async () => {
            try {
              const res = await axios.get('https://interfast-backend-95ww.onrender.com/api/invoices/mass-reminder/status');
              if (res.data && res.data.isSending) {
                setIsMassSending(true);
                setMassStatus(`Difusión en progreso: ${res.data.sent} de ${res.data.total} enviados...`);
              } else {
                clearInterval(pollInterval);
                setIsMassSending(false);
                await fetchInvoices();
                if (res.data && res.data.total > 0) {
                  setMassStatus(`✅ Difusión finalizada: ${res.data.sent}/${res.data.total} notificados.`);
                }
                setTimeout(() => setMassStatus(null), 8000);
              }
            } catch (err) {
              console.error("Error sondeando estado:", err);
            }
          }, 3500);
        }
      } catch (err) {
        console.error("Error verificando difusión activa:", err);
      }
    };
    checkActiveMassSend();
  }, []);

  const handleGenerate = async () => {
    if (!window.confirm('¿Estás seguro de generar las facturas del mes actual para todos los clientes activos?')) return;
    setLoading(true);
    try {
      const res = await axios.post('https://interfast-backend-95ww.onrender.com/api/invoices/generate');
      alert(res.data.message);
      fetchInvoices();
    } catch (error) {
      console.error(error);
      alert('Error al generar facturas');
    }
    setLoading(false);
  };

  const handleDeleteInvoice = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas anular y eliminar esta factura? Si te equivocaste de monto, podrás generarla nuevamente tras corregir el Plan del cliente.')) return;
    
    setLoading(true);
    try {
      await axios.delete(`https://interfast-backend-95ww.onrender.com/api/invoices/${id}`);
      fetchInvoices();
    } catch (error) {
      console.error(error);
      alert('Error al eliminar factura: ' + (error.response?.data?.error || error.message));
    }
    setLoading(false);
  };

  const handleAfipEmit = async (id) => {
    if (!window.confirm('¿Confirmar emisión de Factura Electrónica a ARCA/AFIP? Esto generará un CAE oficial.')) return;
    setLoading(true);
    try {
      const res = await axios.post(`https://interfast-backend-95ww.onrender.com/api/invoices/${id}/afip`);
      alert(res.data.message + ' CAE: ' + res.data.cae);
      fetchInvoices();
    } catch (error) {
      console.error(error);
      alert('Error ARCA: ' + (error.response?.data?.error || error.message));
    }
    setLoading(false);
  };

  const handleMassAfip = async () => {
    const invoicesToEmit = selectedInvoices.filter(id => {
      const inv = invoices.find(i => i.id === id);
      return inv && inv.status === 'PAID' && !inv.afipCae;
    });

    if (invoicesToEmit.length === 0) {
      return alert('No hay facturas válidas seleccionadas. Tienen que estar Pagadas y sin emitir.');
    }

    if (!window.confirm(`¿Emitir ${invoicesToEmit.length} facturas a ARCA masivamente? Las que fallen revelarán el motivo pero continuará el bloque.`)) return;
    
    setLoading(true);
    try {
      const res = await axios.post(`https://interfast-backend-95ww.onrender.com/api/invoices/mass-afip`, {
        invoiceIds: invoicesToEmit
      });
      alert(res.data.message);
      setSelectedInvoices([]);
      fetchInvoices();
    } catch (error) {
      console.error(error);
      alert('Error ARCA Masivo: ' + (error.response?.data?.error || error.message));
    }
    setLoading(false);
  };

  const handlePayClick = (inv) => {
    setPayModal({ show: true, inv, amount: inv.totalAmount });
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.put(`https://interfast-backend-95ww.onrender.com/api/invoices/${payModal.inv.id}/pay`, {
        amountPaid: parseFloat(payModal.amount) || 0,
        lateFeeApplied: parseFloat(payModal.inv.calculatedLateFee) || 0,
        totalRequired: parseFloat(payModal.inv.totalAmount) || parseFloat(payModal.amount) || 0,
        method: 'CASH'
      });
      fetchInvoices();
      setSelectedInvoices(prev => prev.filter(id => id !== payModal.inv.id));
      setPayModal({ show: false, inv: null, amount: '' });
    } catch (error) {
      console.error(error);
      alert('Error al registrar pago parcial');
    }
    setLoading(false);
  };

  const handleCancelMassSend = async () => {
    if (!window.confirm('¿Estás seguro de que deseas detener el envío masivo actual de inmediato?')) return;
    try {
      await axios.post('https://interfast-backend-95ww.onrender.com/api/invoices/cancel-mass-send');
      setIsMassSending(false);
      setMassStatus('🛑 Envío masivo detenido por el usuario.');
      await fetchInvoices();
      setTimeout(() => setMassStatus(null), 6000);
    } catch (err) {
      console.error('Error cancelando envío masivo:', err);
      alert('Error al cancelar envío: ' + (err.response?.data?.error || err.message));
    }
  };

  const startMassReminder = async (isSelective = false) => {
    const idsToSend = isSelective 
      ? selectedInvoices 
      : invoices.filter(i => i.status === 'PENDING').map(i => i.id);
    const count = idsToSend.length;
    
    if (count === 0) {
      alert('No hay facturas pendientes seleccionadas para notificar.');
      return;
    }

    const msg = isSelective 
      ? `¿Enviar detalle de deuda y links de pago a los ${count} clientes seleccionados?`
      : `¿Confirmar notificación masiva de DEUDA a TODOS los clientes (${count} facturas pendientes)? (Se enviará progresivamente)`;

    if(!window.confirm(msg)) return;
    
    setLoading(true);
    try {
      const res = await axios.post('https://interfast-backend-95ww.onrender.com/api/invoices/mass-reminder', {
        invoiceIds: idsToSend
      });
      setSelectedInvoices([]);
      setIsMassSending(true);
      setMassStatus(`Iniciando envío a ${count} facturas...`);

      // Mecanismo de sondeo (polling) sin bloquear la navegación
      const pollInterval = setInterval(async () => {
        try {
          const statusRes = await axios.get('https://interfast-backend-95ww.onrender.com/api/invoices/mass-reminder/status');
          if (statusRes.data && statusRes.data.isSending) {
            setIsMassSending(true);
            setMassStatus(`Difusión en progreso: ${statusRes.data.sent} de ${statusRes.data.total} enviados...`);
          } else if (statusRes.data && !statusRes.data.isSending) {
            clearInterval(pollInterval);
            setIsMassSending(false);
            await fetchInvoices(); // Refresca las filas a 'Notificado V1'
            if (statusRes.data.total > 0) {
              setMassStatus(`✅ Difusión completada: ${statusRes.data.sent}/${statusRes.data.total} notificados.`);
            }
            setTimeout(() => setMassStatus(null), 8000); // Ocultar toast después de 8 segundos
          }
        } catch (e) {
          console.error("Error sondeando estado:", e);
        }
      }, 3500);

    } catch(err) {
      console.error(err);
      setIsMassSending(false);
      alert('Error en el envío masivo: ' + (err.response?.data?.error || err.message));
    }
    setLoading(false);
  };

  const startMassiveWarning = async (isSelective = false) => {
    const idsToSend = isSelective 
      ? selectedInvoices 
      : invoices.filter(i => i.status === 'PENDING').map(i => i.id);
    const count = idsToSend.length;
    
    if (count === 0) {
      alert('No hay facturas pendientes seleccionadas para advertir.');
      return;
    }

    const msg = isSelective 
      ? `⚠️ ¿Confirmar AVISO DE CORTE a los ${count} clientes seleccionados mediante el Robot? (Se enviará progresivamente)`
      : `⚠️ ¿Confirmar AVISO DE CORTE masivo a TODOS los deudores (${count} clientes)? (Se enviará progresivamente)`;

    if(!window.confirm(msg)) return;
    
    setLoading(true);
    try {
      const res = await axios.post('https://interfast-backend-95ww.onrender.com/api/invoices/mass-warning', {
        invoiceIds: idsToSend
      });
      setSelectedInvoices([]);
      setIsMassSending(true);
      setMassStatus(`Iniciando avisos de corte a ${count} facturas...`);

      const pollInterval = setInterval(async () => {
        try {
          const statusRes = await axios.get('https://interfast-backend-95ww.onrender.com/api/invoices/mass-reminder/status');
          if (statusRes.data && statusRes.data.isSending) {
            setIsMassSending(true);
            setMassStatus(`Avisos de corte en progreso: ${statusRes.data.sent} de ${statusRes.data.total} advertidos...`);
          } else if (statusRes.data && !statusRes.data.isSending) {
            clearInterval(pollInterval);
            setIsMassSending(false);
            await fetchInvoices();
            if (statusRes.data.total > 0) {
              setMassStatus(`✅ Avisos de corte completados: ${statusRes.data.sent}/${statusRes.data.total} clientes advertidos.`);
            }
            setTimeout(() => setMassStatus(null), 8000);
          }
        } catch (e) {
          console.error("Error sondeando estado:", e);
        }
      }, 3500);
    } catch(err) {
      console.error(err);
      setIsMassSending(false);
      alert('Error en el robot: ' + (err.response?.data?.error || err.message));
    }
    setLoading(false);
  };
  
   const getCentsVal = (inv) => {
     return (((parseInt(inv.clientId || (inv.client && inv.client.id) || inv.id || 1) % 999) + 1) / 100);
   };

// Utility function to determine the active vencimiento
const getInvoiceActiveVencimiento = (inv, checkDate = new Date()) => {
  const invMonth = inv.month || (inv.dueDate ? new Date(inv.dueDate).getMonth() + 1 : (new Date().getMonth() + 1));
  const invYear = inv.year || (inv.dueDate ? new Date(inv.dueDate).getFullYear() : new Date().getFullYear());

  let day1 = 10;
  let day2 = 15;
  let day3 = 20;

  if (inv.dueDate1) {
    const d1Obj = new Date(inv.dueDate1);
    if (!isNaN(d1Obj.getTime())) day1 = d1Obj.getDate();
  }
  if (inv.dueDate2) {
    const d2Obj = new Date(inv.dueDate2);
    if (!isNaN(d2Obj.getTime())) day2 = d2Obj.getDate();
  }
  if (inv.dueDate3) {
    const d3Obj = new Date(inv.dueDate3);
    if (!isNaN(d3Obj.getTime())) day3 = d3Obj.getDate();
  }

  // Hasta las 23:59:59.999 del día respectivo
  const limit1 = new Date(invYear, invMonth - 1, day1, 23, 59, 59, 999);
  const limit2 = new Date(invYear, invMonth - 1, day2, 23, 59, 59, 999);
  const limit3 = new Date(invYear, invMonth - 1, day3, 23, 59, 59, 999);

  let activeV = 'V1';
  let activeAmount = inv.priceV1 || inv.originalAmount;

  if (inv.status === 'PENDING') {
    if (checkDate > limit3 && inv.priceV4) {
      activeV = 'V4'; activeAmount = inv.priceV4;
    } else if (checkDate > limit2 && inv.priceV3) {
      activeV = 'V3'; activeAmount = inv.priceV3;
    } else if (checkDate > limit1 && inv.priceV2) {
      activeV = 'V2'; activeAmount = inv.priceV2;
    }
  }
  return { activeV, activeAmount };
};



  const manualWhatsApp = (inv) => {
    if (!inv.client.phone) {
      alert('Este cliente no tiene teléfono registrado.');
      return;
    }
    const phone = inv.client.phone.replace(/\D/g, '');
    const { activeV, activeAmount } = getInvoiceActiveVencimiento(inv);
    const centsVal = getCentsVal(inv);
    
    // El total activo con los centavos correctos
    const totalConCentavos = parseFloat(activeAmount) + centsVal;
    const totalEs = totalConCentavos.toLocaleString('es-AR', {minimumFractionDigits: 2});
    const originalConCentavos = parseFloat(inv.originalAmount) + centsVal;
    
    // Future Vencimientos Text
    const formatD = (d) => { if (!d) return 'N/A'; const dt = new Date(d); return `${dt.getDate().toString().padStart(2, '0')}/${(dt.getMonth() + 1).toString().padStart(2, '0')}/${dt.getFullYear()}`; };
    
    let pricesText = '';
    if (activeV === 'V1' || activeV === 'V2' || activeV === 'V3' || activeV === 'V4') {
      pricesText += `El total a abonar varía según el día de pago:\n`;
      if (activeV === 'V1' && inv.priceV1) pricesText += `Venc. 1 (Hasta el día 10 inclusive): *$${(parseFloat(inv.priceV1) + centsVal).toLocaleString('es-AR', {minimumFractionDigits:2})}*\n`;
      if ((activeV === 'V1' || activeV === 'V2') && inv.priceV2) pricesText += `Venc. 2 (Día 11 al 15): *$${(parseFloat(inv.priceV2) + centsVal).toLocaleString('es-AR', {minimumFractionDigits:2})}*\n`;
      if ((activeV === 'V1' || activeV === 'V2' || activeV === 'V3') && inv.priceV3) pricesText += `Venc. 3 (Día 16 al 20): *$${(parseFloat(inv.priceV3) + centsVal).toLocaleString('es-AR', {minimumFractionDigits:2})}*\n`;
      if (inv.priceV4) pricesText += `Venc. 4 (Día 21 al 31): *$${(parseFloat(inv.priceV4) + centsVal).toLocaleString('es-AR', {minimumFractionDigits:2})}*\n`;
      pricesText += '\n';
    }

    const pdfUrl = `https://interfast-backend-95ww.onrender.com/api/bot/factura-pdf?invoiceId=${inv.id}&v=${activeV}`;
    const mpLink = `https://interfast-backend-95ww.onrender.com/api/invoices/${inv.id}/mercadopago/redirect`;
    
    const montoOriginalText = activeV === 'V1' ? `💰 *Monto Original:* $${originalConCentavos.toLocaleString('es-AR', {minimumFractionDigits:2})}\n\n` : '';
    const message = `Hola ${inv.client.name}! 👋🏻\n\nTe acercamos el detalle de tu factura de Internet:\n📅 *Período:* ${String(inv.month).padStart(2,'0')}/${inv.year}\n${montoOriginalText}${pricesText}📥 *Descargá tu factura PDF aquí:* \n${pdfUrl}\n\n🚀 *MÉTODO RECOMENDADO (Transferencia sin recargos):*\nPodés abonar al Alias Mercado Pago: *INTERFASTSM* (SIN COMISIÓN)\n👉 *Monto exacto para imputación automática: $${totalEs}* (es indispensable transferir con el centavo exacto que figura ahí).\nUna vez transferido, envíanos la foto del comprobante por aquí.\n\n📱 *NUEVO: Gestioná tus servicios desde nuestra App*\nIngresá a tu cuenta para ver facturas, informar pagos y realizar gestiones las 24hs:\n👉 https://interfast-backend-95ww.onrender.com/portal\n\n¡Muchas gracias!`;
    
    if (!window.confirm('¿Enviar Notificación de Deuda por WhatsApp mediante el Robot?')) return;
    axios.post('https://interfast-backend-95ww.onrender.com/api/bot/send-custom-message', {
      phone: phone,
      message: message
    }).then(res => alert(res.data.message))
      .catch(err => alert(err.response?.data?.error || 'Error enviando WhatsApp'));
  };

  const warningWhatsApp = (inv) => {
    if (!inv.client.phone) {
      alert('Este cliente no tiene teléfono registrado.');
      return;
    }
    const phone = inv.client.phone.replace(/\D/g, '');
    const centavos = String(((inv.clientId || (inv.client && inv.client.id) || inv.id || 1) % 99) + 1).padStart(2, '0');
    const totalEs = `${Math.floor(inv.totalAmount)},${centavos}`;
    const dueDateStr = inv.dueDate1 ? new Date(inv.dueDate1).toLocaleDateString('es-AR') : (inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('es-AR') : `10/${String(inv.month).padStart(2, '0')}/${inv.year}`);
    const pdfUrl = `https://interfast-backend-95ww.onrender.com/api/bot/factura-pdf?invoiceId=${inv.id}`;
    const message = `Hola ${inv.client.name}! ⚠️\n\nTe contactamos desde administración. A la fecha no registramos el pago de tu factura de Internet:\n📅 *Período:* ${inv.month}/${inv.year}\n⏰ *Venció el:* ${dueDateStr}\n💰 *Saldo Adeudado:* *$${totalEs}*\n\nPor este motivo, te enviamos este AVISO DE CORTE.\n\n📥 *Podés descargar tu factura con los 4 vencimientos en PDF aquí:* \n${pdfUrl}\n\n🚀 *MÉTODO RECOMENDADO PARA REGULARIZAR AL INSTANTE:*\nPodés transferir al Alias Mercado Pago: *interfastsm*\n👉 *Monto exacto para imputación automática: $${totalEs}* (respeta los centavos para acreditar en segundos).\nEnvíanos la captura del comprobante por aquí para evitar la suspensión del servicio.\n\n📱 *NUEVO: Gestioná tus servicios desde nuestra App*\nIngresá a tu cuenta para ver facturas, pagar con tarjeta o sumarte al débito automático:\n👉 https://interfast-backend-95ww.onrender.com/portal\n\n⚠️ *Si ya realizaste tu pago o transferencia en las últimas horas, por favor desestima este mensaje.*\n\n¡Muchas gracias!`;
    
    if (!window.confirm('¿Enviar Aviso de Corte por WhatsApp mediante el Robot?')) return;
    axios.post('https://interfast-backend-95ww.onrender.com/api/bot/send-custom-message', {
      phone: phone,
      message: message
    }).then(res => alert(res.data.message))
      .catch(err => alert(err.response?.data?.error || 'Error enviando WhatsApp'));
  };

  const mercadoPagoWhatsApp = (inv) => {
    if (!inv.client.phone) {
      alert('Este cliente no tiene teléfono registrado.');
      return;
    }
    const phone = inv.client.phone.replace(/\D/g, '');
    
    const { activeV, activeAmount } = getInvoiceActiveVencimiento(inv);
    const centsVal = getCentsVal(inv);
    const totalConCentavos = parseFloat(activeAmount) + centsVal;
    const totalEs = totalConCentavos.toLocaleString('es-AR', {minimumFractionDigits: 2});

    const mpLink = `https://interfast-backend-95ww.onrender.com/api/invoices/${inv.id}/mercadopago/redirect`;
    
    const message = `Hola ${inv.client.name}! 👋🏻\n\nTe compartimos el *Link de Pago* para que puedas abonar tu factura de Internet de forma rápida y segura a través de Mercado Pago.\n\n📅 *Período:* ${String(inv.month).padStart(2,'0')}/${inv.year}\n💰 *Total a abonar hoy:* *$${totalEs}*\n\n💳 *Aboná desde aquí:*\n${mpLink}\n\n⚠️ *Importante:* Al pagar a través de este link, la acreditación es inmediata.\n\n¡Muchas gracias!`;
    
    if (!window.confirm('¿Enviar Link de MercadoPago por WhatsApp mediante el Robot?')) return;
    axios.post('https://interfast-backend-95ww.onrender.com/api/bot/send-custom-message', {
      phone: phone,
      message: message
    }).then(res => alert(res.data.message))
      .catch(err => alert(err.response?.data?.error || 'Error enviando WhatsApp'));
  };

  const debitoWhatsApp = (inv) => {
    if (!inv.client?.phone) {
      alert('Este cliente no tiene teléfono registrado.');
      return;
    }
    if (!window.confirm(`¿Enviar Link de Suscripción a Pago Automático de MercadoPago por WhatsApp a ${inv.client.name}?`)) return;
    const phone = inv.client.phone.replace(/\D/g, '');
    const debitoLink = `https://interfast-backend-95ww.onrender.com/api/invoices/${inv.id}/mercadopago/debito`;
    const baseEs = Number(inv.originalAmount || inv.priceV1 || 23990).toLocaleString('es-AR', { minimumFractionDigits: 2 });
    const message = `Hola ${inv.client.name}! 👋🏻\n\nTe compartimos el enlace de *Adhesión al Pago Automático de Mercado Pago* para tu servicio de Internet Interfast:\n\n💳 *Suscribite desde aquí:*\n${debitoLink}\n\n💰 *Abono mensual base:* $${baseEs}\n\n✅ Al adherirte con tu tarjeta o cuenta de Mercado Pago, tu cuota mensual se debitará automáticamente sin recargos ni gestiones manuales.\n\n¡Muchas gracias!`;
    axios.post('https://interfast-backend-95ww.onrender.com/api/bot/send-custom-message', { phone, message })
      .then(res => alert(res.data.message || 'Suscripción enviada por WhatsApp'))
      .catch(err => alert(err.response?.data?.error || 'Error enviando WhatsApp'));
  };

  const generatePDF = (inv) => {
    const doc = new jsPDF();
    
    doc.setFont("helvetica");
    
    // Encabezado
    doc.setFontSize(24);
    doc.setTextColor(37, 99, 235); // Blue 600
    doc.text("tkip.net - Servicios de Red", 14, 24);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text("Gestión de Servicios de Internet", 14, 30);
    doc.text(`Fecha de Emisión: ${new Date().toLocaleDateString('es-AR')}`, 14, 36);
    
    // Separator line
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.line(14, 42, 196, 42);

    // Titulo de Comprobante
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.setFont("helvetica", "bold");
    const cbteTipoStr = inv.afipCbteTip === 1 ? 'FACTURA A' : 'FACTURA B';
    const ptoVtaStr = String(inv.afipPuntoVenta || 2).padStart(5, '0');
    const cbteNroStr = String(inv.afipCbteNro || inv.id).padStart(8, '0');
    const titleText = inv.afipCae ? `${cbteTipoStr} - COMPROBANTE OFICIAL ARCA` : "COMPROBANTE DE PAGO ELECTRÓNICO";
    doc.text(titleText, 14, 52);
    
    // Datos del Cliente
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text("Datos del Cliente:", 14, 62);
    
    doc.setTextColor(15, 23, 42);
    doc.text(`Nombre/Razón Social: ${inv.client?.name || 'Cliente Borrado'}`, 14, 68);
    doc.text(`Identificador: TK${String(inv.clientId).padStart(3, '0')}`, 14, 74);
    doc.text(`DNI/CUIT: ${inv.client?.dni || '---'}`, 14, 80);
    doc.text(`Dirección: ${inv.client?.address || '---'}`, 14, 86);

    // Datos de la Factura
    const facturaNroText = inv.afipCae ? `${ptoVtaStr}-${cbteNroStr}` : `F-${inv.year}-${String(inv.month).padStart(2, '0')}-${inv.id}`;
    doc.text(`Factura N°: ${facturaNroText}`, 110, 68);
    if (inv.afipCae) {
      doc.text(`Tipo / Ref: ${cbteTipoStr} (Int: F-${inv.id})`, 110, 74);
      doc.text(`Período: ${String(inv.month).padStart(2, '0')}/${inv.year}`, 110, 80);
      const paidDate = (inv.status === 'PAID' || inv.status === 'PARTIAL') && inv.payments && inv.payments.length > 0 ? new Date(inv.payments[0].paymentDate).toLocaleDateString('es-AR') : new Date().toLocaleDateString('es-AR');
      doc.text(`Fecha de Pago: ${paidDate}`, 110, 86);
      doc.text(`CAE ARCA: ${inv.afipCae}`, 110, 92);
    } else {
      doc.text(`Período de Servicio: ${String(inv.month).padStart(2, '0')}/${inv.year}`, 110, 74);
      const paidDate = (inv.status === 'PAID' || inv.status === 'PARTIAL') && inv.payments && inv.payments.length > 0 ? new Date(inv.payments[0].paymentDate).toLocaleDateString('es-AR') : new Date().toLocaleDateString('es-AR');
      doc.text(`Fecha de Pago: ${paidDate}`, 110, 80);
      doc.text(`Estado: ${inv.status === 'PAID' ? 'CANCELADA (PAGO TOTAL)' : 'PAGO PARCIAL A CUENTA'}`, 110, 86);
    }

    // Tabla de Conceptos
    const originalAmountRounded = inv.originalAmount ? inv.originalAmount.toFixed(2) : '0.00';
    const amountPaid = (inv.status === 'PAID' || inv.status === 'PARTIAL') && inv.payments && inv.payments.length > 0 ? inv.payments.reduce((acc, p) => acc + p.amountPaid, 0) : inv.totalAmount;
    
    const lateFee = amountPaid > parseFloat(originalAmountRounded) ? amountPaid - parseFloat(originalAmountRounded) : 0;
    
    const tableBody = [
      [
        `Abono de Internet (${inv.client?.plan?.name || 'Plan Base'})`,
        `${String(inv.month).padStart(2, '0')}/${inv.year}`,
        `$ ${originalAmountRounded}`,
        `$ ${parseFloat(originalAmountRounded).toFixed(2)}`
      ]
    ];

    if (lateFee > 0) {
      tableBody.push([
        `Recargo por Mora (Pago fuera de término)`,
        `---`,
        `---`,
        `$ ${lateFee.toFixed(2)}`
      ]);
      // Fila sumatoria
      tableBody.push([
        `TOTAL ABONADO`,
        ``,
        ``,
        `$ ${amountPaid.toFixed(2)}`
      ]);
    } else {
      // Si no hubo mora, simplemente dejamos explícito que el total abonado es el base
       tableBody[0][3] = `$ ${amountPaid.toFixed(2)}`;
    }
    
    try {
      autoTable(doc, {
        startY: 100,
        head: [['Descripción', 'Período', 'Precio Base', 'Importe Abonado']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 10, cellPadding: 6 },
        columnStyles: {
          2: { halign: 'right' },
          3: { halign: 'right', fontStyle: 'bold' }
        }
      });
      
      const finalY = doc.lastAutoTable.finalY + 20;

      // Footer
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.setFont("helvetica", "italic");
      doc.text("Este documento es un comprobante válido de certificación de pago emitido por el sistema TKIP.", 14, finalY);
      doc.text("Cualquier duda administrativa comuníquese con nuestro soporte oficial.", 14, finalY + 6);
      
      let nextY = finalY + 16;
      if (inv.afipCae) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(15, 23, 42);
        doc.text(`Comprobante Autorizado por ARCA (AFIP)`, 14, nextY);
        doc.setFont("helvetica", "normal");
        doc.text(`CAE: ${inv.afipCae}`, 14, nextY + 6);
        doc.text(`Vencimiento CAE: ${inv.afipVtoCae ? inv.afipVtoCae.replace(/(\d{4})(\d{2})(\d{2})/, '$3/$2/$1') : '---'}`, 14, nextY + 12);
        nextY += 22;
      }

      doc.setFont("helvetica", "bold");
      doc.setTextColor(37, 99, 235);
      doc.text("¡Gracias por confiar en TKIP ISP!", 14, nextY);
      
      // Guardar
      const safeClientName = (inv.client?.name || 'Cliente').replace(/[^a-z0-9]/gi, '_');
      const today = new Date();
      const day = String(today.getDate()).padStart(2, '0');
      const month = String(today.getMonth() + 1).padStart(2, '0');
      
      doc.save(`Recibo_${safeClientName}_${day}-${month}.pdf`);
    } catch(err) {
      console.error(err);
      alert('Hubo un error del sistema al generar el PDF.');
    }
  };

  const handleExportExcel = () => {
    if (filteredInvoices.length === 0) {
      alert("No hay facturas para exportar con los filtros actuales.");
      return;
    }

    const data = filteredInvoices.map(inv => {
      let estado = 'PENDIENTE';
      if (inv.status === 'PAID') estado = 'PAGADO';
      if (inv.status === 'PARTIAL') estado = 'PARCIAL';

      return {
        'Cliente': inv.client?.name || 'Cliente borrado',
        'ID Cliente': `TK${String(inv.clientId).padStart(3, '0')}`,
        'DNI/CUIT': inv.client?.dni || '',
        'Teléfono': inv.client?.phone || '',
        'Período': `${String(inv.month).padStart(2, '0')}/${inv.year}`,
        'Vencimiento': new Date(inv.dueDate).toLocaleDateString('es-AR'),
        'Original ($)': inv.originalAmount,
        'Mora ($)': inv.calculatedLateFee || 0,
        'Total a Pagar ($)': inv.totalAmount,
        'Estado': estado,
        'Monto Abonado ($)': (inv.status === 'PAID' || inv.status === 'PARTIAL') && inv.payments && inv.payments.length > 0 
          ? inv.payments.reduce((acc, p) => acc + p.amountPaid, 0) 
          : (inv.status === 'PAID' ? inv.totalAmount : 0)
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Facturas");
    
    // Auto-size columns slightly
    const colWidths = [
      { wch: 30 }, // Cliente
      { wch: 15 }, // ID
      { wch: 15 }, // DNI
      { wch: 15 }, // Tel
      { wch: 10 }, // Período
      { wch: 15 }, // Vencimiento
      { wch: 12 }, // Original
      { wch: 10 }, // Mora
      { wch: 15 }, // Total
      { wch: 15 }, // Estado
      { wch: 18 }  // Abonado
    ];
    worksheet['!cols'] = colWidths;

    XLSX.writeFile(workbook, `Facturacion_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const filteredInvoices = invoices.filter(inv => {
    const isSearchingDate = (startDate !== '' && endDate !== '');
    const term = searchTerm.toLowerCase();
    const clientName = (inv.client?.name || '').toLowerCase();
    const clientDni = (inv.client?.dni || '').toLowerCase();
    
    const isAnyFilterActive = isSearchingDate || term !== '' || statusFilter !== 'ALL' || paymentFilter !== 'ALL';

    // Ocultar facturas Pagadas solo en la vista por defecto sin filtros activos
    if (inv.status === 'PAID' && !isAnyFilterActive) {
      return false;
    }

    const hasMatchingPayment = (inv.payments || []).some(p => 
      (p.mpPaymentId && p.mpPaymentId.toLowerCase().includes(term)) ||
      (p.externalTransactionId && p.externalTransactionId.toLowerCase().includes(term)) ||
      (p.id && p.id.toString().includes(term))
    );

    if (term && !clientName.includes(term) && !clientDni.includes(term) && !inv.id.toString().includes(term) && !hasMatchingPayment) {
      return false;
    }

    // 1. Period Filter (Date Range Calendar)
    if (isSearchingDate) {
       const start = new Date(startDate);
       start.setHours(0, 0, 0, 0);
       const end = new Date(endDate);
       end.setHours(23, 59, 59, 999);
       
       const dueDate = new Date(inv.dueDate);
       const created = new Date(inv.createdAt);
       const updated = new Date(inv.updatedAt);
       const paymentDates = (inv.payments || []).map(p => new Date(p.paymentDate || p.createdAt || inv.updatedAt));
       
       const allDates = [dueDate, created, updated, ...paymentDates];
       const matchesDate = allDates.some(d => !isNaN(d) && d >= start && d <= end);
       
       if (!matchesDate) {
         return false;
       }
    }

    // 2. Payment Method Filter
    if (paymentFilter === 'CASH') {
      if (!inv.payments || !inv.payments.some(p => p.method === 'CASH')) return false;
    }
    if (paymentFilter === 'MERCADOPAGO') {
      if (!inv.payments || !inv.payments.some(p => p.method === 'MERCADOPAGO')) return false;
    }
    
    // 3. Status Filter
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'UNBILLED') {
        if (inv.status !== 'PAID' || inv.afipCae) return false;
      } else {
        if (inv.status !== statusFilter) return false;
        
        // Si se filtran Pagados y no hay filtro de fecha activo, mostrar solo los del mes actual
        if (statusFilter === 'PAID' && !isSearchingDate) {
          const currentMonth = new Date().getMonth() + 1;
          const currentYear = new Date().getFullYear();
          if (inv.month !== currentMonth || inv.year !== currentYear) {
            return false;
          }
        }
      }
    }

    return true;
  });

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const now = new Date();
      const allSelectableIds = filteredInvoices.filter(inv => {
        const recentlyNotified = inv.notifiedAt && (now - new Date(inv.notifiedAt)) < 24 * 60 * 60 * 1000;
        const isDebito = inv.client?.debitoAutomatico;
        return (!isDebito && inv.status === 'PENDING' && !recentlyNotified) || (inv.status === 'PAID' && !inv.afipCae);
      }).map(inv => inv.id);
      setSelectedInvoices(allSelectableIds);
    } else {
      setSelectedInvoices([]);
    }
  };

  const handleSelectOne = (id) => {
    if (selectedInvoices.includes(id)) {
      setSelectedInvoices(selectedInvoices.filter(selectedId => selectedId !== id));
    } else {
      setSelectedInvoices([...selectedInvoices, id]);
    }
  };

  const selectableCount = filteredInvoices.filter(inv => inv.status === 'PENDING' || (inv.status === 'PAID' && !inv.afipCae)).length;
  const isAllSelected = selectableCount > 0 && selectedInvoices.length === selectableCount;

  return (
    <div className="space-y-6 relative">
      {massStatus && (
        <div className="fixed top-4 right-4 bg-slate-900/95 backdrop-blur-md border border-slate-700 text-white px-5 py-3 rounded-xl shadow-2xl z-[9999] font-bold text-sm flex items-center gap-4 animate-in fade-in slide-in-from-top duration-200">
          <MessageCircle size={18} className={isMassSending ? "text-emerald-400 animate-pulse" : "text-emerald-400"} />
          <span>{massStatus}</span>
          {isMassSending && (
            <button
              onClick={handleCancelMassSend}
              className="bg-red-600 hover:bg-red-700 active:scale-95 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer ml-2"
              title="Detener el proceso de envío masivo inmediatamente"
            >
              <XCircle size={14} />
              Detener Envío
            </button>
          )}
        </div>
      )}
      <header className="flex flex-col 2xl:flex-row justify-between items-start 2xl:items-center gap-4 bg-white p-4 2xl:p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="w-full 2xl:w-auto">
          <h2 className="text-2xl 2xl:text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <FileText className="text-blue-600" size={32} />
            Facturación Mensual
            <span className="text-sm font-bold bg-blue-100 text-blue-700 px-3 py-1 rounded-full mt-1 ml-2">
              {filteredInvoices.length} {filteredInvoices.length === 1 ? 'Factura' : 'Facturas'}
            </span>
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-slate-500 text-sm">Filtros:</p>
            <input 
              type="text"
              placeholder="🔍 Buscar cliente..."
              value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}
              className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none w-48 focus:ring-2 focus:ring-blue-500"
            />
            <input 
              type="date"
              value={startDate} onChange={e=>setStartDate(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none"
              title="Fecha Desde"
            />
            <span className="text-slate-400">-</span>
            <input 
              type="date"
              value={endDate} onChange={e=>setEndDate(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none"
              title="Fecha Hasta"
            />
            <select 
              value={paymentFilter} onChange={e=>setPaymentFilter(e.target.value)}
              className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none p-1"
            >
              <option value="ALL">Todas las Facturas</option>
              <option value="CASH">💰 Solo Efectivo</option>
              <option value="MERCADOPAGO">💳 Solo Web</option>
            </select>
            <select 
              value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}
              className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 outline-none p-1"
            >
              <option value="ALL">Todos los Estados</option>
              <option value="PAID">✅ Pagados</option>
              <option value="PENDING">⏳ Pendientes</option>
              <option value="PARTIAL">⚠️ Parciales</option>
              <option value="UNBILLED">🧾 Sin Facturar en ARCA</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center w-full 2xl:w-auto mt-2 2xl:mt-0">
          {selectedInvoices.length > 0 && (
            <div className="flex bg-slate-100 rounded-xl p-1 gap-1">
              <button 
                onClick={handleMassAfip} disabled={loading}
                className="bg-sky-500 hover:bg-sky-600 text-white px-3 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center gap-1.5 text-xs"
              >
                <Landmark size={16} />
                Lote AFIP ({selectedInvoices.length})
              </button>
              <button 
                onClick={() => startMassReminder(true)} disabled={loading}
                className="bg-green-500 hover:bg-green-600 text-white px-3 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center gap-1.5 text-xs"
              >
                <MessageCircle size={16} />
                Notificar Deuda ({selectedInvoices.length})
              </button>
              <button 
                onClick={() => startMassiveWarning(true)} disabled={loading}
                className="bg-orange-500 hover:bg-orange-600 text-white px-3 py-2 rounded-lg font-bold shadow-sm transition-colors flex items-center gap-1.5 text-xs"
              >
                <AlertCircle size={16} />
                Corte ({selectedInvoices.length})
              </button>
            </div>
          )}
          <button 
            onClick={handleExportExcel} disabled={loading}
            className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm transition-colors flex items-center gap-2 disabled:bg-emerald-400"
          >
            <Download size={16} />
            Exportar
          </button>
          {selectedInvoices.length === 0 && (
            <>
              <button 
                onClick={() => startMassReminder(false)} disabled={loading}
                className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm transition-colors flex items-center gap-2 disabled:bg-green-400"
              >
                <MessageCircle size={16} />
                {loading ? 'Trabajando...' : 'Notificar Deuda'}
              </button>
              <button 
                onClick={() => startMassiveWarning(false)} disabled={loading}
                className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm transition-colors flex items-center gap-2 disabled:bg-orange-400"
              >
                <AlertCircle size={16} />
                {loading ? 'Trabajando...' : 'Avisar Corte'}
              </button>
            </>
          )}
          <button 
            onClick={handleOpenSingleModal} disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm shadow-emerald-200 transition-colors flex items-center gap-2 disabled:bg-emerald-400"
            title="Generar factura o deuda mensual para un cliente específico"
          >
            <UserCheck size={16} />
            Generar Deuda Individual
          </button>
          <button 
            onClick={handleGenerate} disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-sm font-medium shadow-sm shadow-indigo-200 transition-colors flex items-center gap-2 disabled:bg-indigo-400"
            title="Generar facturas mensuales para todos los clientes activos"
          >
            <Play size={16} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Procesando...' : 'Generar Deuda'}
          </button>
        </div>
      </header>

      {/* Tabla de Facturas */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-100">
                <th className="px-2 py-2 font-semibold text-center w-12">
                  <input 
                    type="checkbox" 
                    onChange={handleSelectAll}
                    checked={isAllSelected}
                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                  />
                </th>
                <th className="px-2 py-2 font-semibold">Cliente</th>
                <th className="px-2 py-2 font-semibold text-center">Período</th>
                <th className="px-2 py-2 font-semibold text-center">Vencimiento</th>
                <th className="px-2 py-2 font-semibold text-right">Original</th>
                <th className="px-2 py-2 font-semibold text-right text-orange-500">Mora</th>
                <th className="px-2 py-2 font-semibold text-right text-blue-600">Total a Pagar</th>
                <th className="px-2 py-2 font-semibold text-center">Estado</th>
                <th className="px-2 py-2 font-semibold text-center ">Fecha de Pago</th>
                <th className="px-2 py-2 font-semibold text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan="10" className="px-6 py-16 text-center text-slate-400">
                    <FileText className="mx-auto mb-3 opacity-20" size={48} />
                    <p className="text-lg font-medium text-slate-500">Aún no hay facturas aquí.</p>
                  </td>
                </tr>
              ) : (
                [...filteredInvoices].sort((a, b) => (a.client?.name || '').localeCompare(b.client?.name || '')).map(inv => {
                  const isPaid = inv.status === 'PAID';
                  const isDebito = inv.client?.debitoAutomatico;
                  const { activeV } = getInvoiceActiveVencimiento(inv);
                  const notifiedV = inv.notifiedAt ? getInvoiceActiveVencimiento(inv, new Date(inv.notifiedAt)).activeV : null;
                  const isUpToDateNotified = notifiedV === activeV;
                  const isSelectable = !isPaid;
                  const centsVal = getCentsVal(inv);
                  const displayOriginal = parseFloat(inv.originalAmount) + centsVal;
                  const displayTotal = parseFloat(inv.totalAmount) + centsVal;
                  
                  const actualPaidAmount = (inv.payments && inv.payments.length > 0)
                    ? inv.payments.reduce((sum, p) => sum + parseFloat(p.amountPaid || 0), 0)
                    : 0;
                  const finalDisplayTotal = (isPaid && actualPaidAmount > 0) ? actualPaidAmount : displayTotal;

                  return (
                    <tr key={inv.id} className={`transition-colors ${isPaid ? 'bg-slate-50/50' : 'hover:bg-slate-50'}`}>
                      <td className="px-2 py-2 text-center">
                        {isSelectable && (
                          <input 
                            type="checkbox" 
                            onChange={() => handleSelectOne(inv.id)}
                            checked={selectedInvoices.includes(inv.id)}
                            className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer mt-1"
                          />
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="font-semibold text-slate-900">{inv.client?.name || 'Cliente borrado'}</div>
                        <div className="text-xs text-blue-600 font-bold uppercase tracking-wider">
                          TK{String(inv.clientId).padStart(3, '0')}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center font-medium text-slate-600">
                        {String(inv.month).padStart(2, '0')}/{inv.year}
                      </td>
                      <td className="px-2 py-2 text-center text-slate-600">
                        {new Date(inv.dueDate).toLocaleDateString('es-AR')}
                      </td>
                      <td className="px-2 py-2 text-right text-slate-600">
                        ${displayOriginal.toLocaleString(undefined, {minimumFractionDigits: 2})}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {inv.calculatedLateFee > 0 ? (
                          <span className="text-orange-500 font-bold inline-flex items-center gap-1">
                            <AlertCircle size={14} /> +${inv.calculatedLateFee.toLocaleString(undefined, {minimumFractionDigits: 2})}
                          </span>
                        ) : (
                          <span className="text-slate-300">---</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <span className={`font-bold ${isPaid ? 'text-slate-500 line-through' : 'text-slate-900 text-base'}`}>
                          ${finalDisplayTotal.toLocaleString(undefined, {minimumFractionDigits: 2})}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                              <CheckCircle size={14} /> PAGADO
                            </span>
                          ) : inv.status === 'PARTIAL' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                              <CheckCircle size={14} /> PARCIAL
                            </span>
                          ) : (
                            <>
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                                <Clock size={14} /> PENDIENTE
                              </span>
                              {isDebito && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700">
                                  <CreditCard size={10} /> DÉBITO AUT.
                                </span>
                              )}
                              {!isDebito && inv.status === 'PENDING' && isUpToDateNotified && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
                                  <MessageCircle size={10} /> NOTIFICADO {activeV}
                                </span>
                              )}
                            </>
                          )}
                          {inv.client?.status === 'SUSPENDED' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                              <AlertCircle size={10} /> CORTADO
                            </span>
                          )}
                        </div>
                      </td>
                        <td className="px-2 py-2 text-center text-slate-600 text-xs leading-tight">
                          {(inv.status === 'PAID' || inv.status === 'PARTIAL') && inv.payments && inv.payments.length > 0 
                            ? (
                              <>
                                <div className="font-semibold">{new Date(inv.payments[0].paymentDate).toLocaleDateString('es-AR')}</div>
                                <div className="text-[10px] text-slate-400">{new Date(inv.payments[0].paymentDate).toLocaleTimeString('es-AR', {timeStyle: 'short'})} hs</div>
                                {(inv.payments[0].mpPaymentId || inv.payments[0].externalTransactionId) && (
                                  <div className="text-[9px] text-slate-500 font-mono mt-0.5" title="Nro de Operación">
                                    Op: {inv.payments[0].mpPaymentId || inv.payments[0].externalTransactionId}
                                  </div>
                                )}
                              </>
                            )
                            : '-'}
                        </td>
                      <td className="px-2 py-2 text-center">
                        {inv.status !== 'PAID' && (
                          <div className="flex flex-wrap items-center justify-center gap-1.5 w-max">
                            {!isDebito && !isUpToDateNotified && (
                              <button 
                                onClick={() => manualWhatsApp(inv)} 
                                className="text-green-500 hover:text-green-700 transition-colors p-1.5 px-2 rounded-lg hover:bg-green-50 bg-white border border-green-200 flex items-center gap-1 font-bold text-xs" 
                                title={`Notificar ${activeV}`}
                              >
                                <MessageCircle size={14} /> <span className="hidden 2xl:inline">Notificar {activeV}</span>
                              </button>
                            )}
                            {!isDebito && inv.status === 'PENDING' && !isUpToDateNotified && (
                              <button 
                                onClick={() => warningWhatsApp(inv)} 
                                className="text-orange-500 hover:text-orange-700 transition-colors p-1.5 px-2 rounded-lg hover:bg-orange-50 bg-white border border-orange-200 flex items-center gap-1 font-bold text-xs" 
                                title="Aviso de Corte"
                              >
                                <AlertCircle size={14} /> <span className="hidden 2xl:inline">Avisar Corte</span>
                              </button>
                            )}
                            {!isDebito && inv.status === 'PENDING' && (
                              <button 
                                onClick={() => mercadoPagoWhatsApp(inv)} 
                                className="text-sky-500 hover:text-sky-700 transition-colors p-1.5 px-2 rounded-lg hover:bg-sky-50 bg-white border border-sky-200 flex items-center gap-1 font-bold text-xs" 
                                title="Link MercadoPago"
                              >
                                <CreditCard size={14} /> <span className="hidden 2xl:inline">Link MP</span>
                              </button>
                            )}
                            {inv.status === 'PENDING' && (
                              <button
                                onClick={() => debitoWhatsApp(inv)}
                                className="text-indigo-600 hover:text-indigo-800 transition-colors p-1.5 px-2 rounded-lg hover:bg-indigo-50 bg-white border border-indigo-200 flex items-center gap-1 font-bold text-xs"
                                title="Enviar Suscripción a Pago Automático MP por WhatsApp"
                              >
                                <CreditCard size={14} /> <span className="hidden 2xl:inline">Suscripción MP</span>
                              </button>
                            )}
                            {inv.status === 'PENDING' && (
                              <button 
                                onClick={() => handleDeleteInvoice(inv.id)} 
                                className="text-red-500 hover:text-red-700 transition-colors p-1.5 px-2 rounded-lg hover:bg-red-50 bg-white border border-red-200" 
                                title="Anular Factura"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        )}
                        {(inv.status === 'PAID' || inv.status === 'PARTIAL') && (
                          <div className="flex flex-col gap-2 mt-2">
                            <button 
                              onClick={() => generatePDF(inv)}
                              className="bg-slate-800 hover:bg-slate-700 text-white transition-colors px-3 py-1.5 rounded-lg flex items-center justify-center gap-2 w-full text-xs font-medium shadow-sm"
                              title="Descargar Comprobante PDF"
                            >
                              <Download size={14} /> Descargar PDF
                            </button>
                            {inv.status === 'PAID' && !inv.afipCae && (
                              <button 
                                onClick={() => handleAfipEmit(inv.id)}
                                className="bg-sky-600 hover:bg-sky-700 text-white transition-colors px-3 py-1.5 rounded-lg flex items-center justify-center gap-2 w-full text-xs font-bold shadow-sm"
                                title="Declarar recibo a ARCA"
                              >
                                <Landmark size={14} /> Emitir ARCA
                              </button>
                            )}
                            {inv.status === 'PAID' && (
                              <button 
                                onClick={() => handleSendWhatsAppReceipt(inv.id)}
                                className="bg-green-600 hover:bg-green-700 text-white transition-colors px-3 py-1.5 rounded-lg flex items-center justify-center gap-2 w-full text-xs font-bold shadow-sm"
                                title="Enviar Factura manualmente por WhatsApp (En caso de que Sofi falle)"
                              >
                                <MessageCircle size={14} /> Enviar WhatsApp
                              </button>
                            )}
                            {inv.afipCae && (
                              <div className="bg-emerald-50 text-emerald-800 px-3 py-2 rounded-lg flex flex-col items-center justify-center border border-emerald-200 mt-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">CAE APROBADO</span>
                                <span className="font-mono text-xs font-bold">{inv.afipCae}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      {payModal.show && payModal.inv && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="bg-slate-50 p-6 border-b border-slate-100">
              <h3 className="text-xl font-bold text-slate-800">Recibir Pago</h3>
              <p className="text-sm text-slate-500 mt-1">Saldar total o recibir monto parcial.</p>
            </div>
            <form onSubmit={submitPayment} className="p-6 space-y-5">
              
              <div className="bg-blue-50 text-blue-800 p-4 rounded-xl border border-blue-100 flex justify-between items-center">
                <span className="font-semibold text-sm">Cobro Ideal:</span>
                <span className="font-black text-lg">${(parseFloat(payModal.inv.totalAmount) + getCentsVal(payModal.inv)).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Monto Entregado por Cliente ($)</label>
                <input 
                  type="number" 
                  step="0.01"
                  required
                  value={payModal.amount} 
                  onChange={e => setPayModal({...payModal, amount: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-xl font-bold rounded-xl px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-center"
                />
                {parseFloat(payModal.amount) < parseFloat(payModal.inv.totalAmount) && (
                  <p className="text-orange-600 text-xs font-bold mt-2 flex items-center gap-1">
                    <AlertCircle size={14}/> La factura quedará en estado PARCIAL.
                  </p>
                )}
              </div>
              
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setPayModal({show:false, inv:null, amount:''})} className="flex-1 bg-white border border-slate-200 text-slate-600 px-4 py-3 rounded-xl font-bold hover:bg-slate-50 transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={loading} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 rounded-xl font-bold shadow-md shadow-emerald-200 transition-colors">
                  {loading ? 'Cobrando...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Generar Deuda Individual */}
      {singleModal.show && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-6 text-white flex justify-between items-start">
              <div>
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <UserCheck size={22} />
                  Generar Deuda Individual
                </h3>
                <p className="text-emerald-100 text-sm mt-1">
                  Genera la factura o actualiza el monto pendiente de un cliente puntual.
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setSingleModal(prev => ({ ...prev, show: false }))}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerateSingle} className="p-6 space-y-4">
              {/* Selector / Buscador Interactivo de Abonado */}
              {(() => {
                const selectedClient = singleModal.clientId 
                  ? availableClients.find(c => c.id === parseInt(singleModal.clientId))
                  : null;

                if (selectedClient) {
                  return (
                    <div className="p-4 bg-emerald-50 border-2 border-emerald-300/80 rounded-2xl animate-in fade-in duration-200">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-200/80 px-2 py-0.5 rounded-md">
                            Abonado Seleccionado
                          </span>
                          <h4 className="text-base font-black text-slate-900 mt-1">{selectedClient.name}</h4>
                          <p className="text-xs text-slate-600 font-medium mt-0.5">
                            DNI: <span className="font-bold">{selectedClient.dni || 'S/D'}</span> • Tel: {selectedClient.phone || 'S/T'} • Nodo: {selectedClient.mainNode || 'Principal'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSingleModal(prev => ({ ...prev, clientId: '', searchQuery: '' }))}
                          className="text-xs font-bold text-slate-600 hover:text-emerald-700 bg-white border border-slate-200 hover:border-emerald-300 px-3 py-1.5 rounded-xl shadow-sm transition-all flex items-center gap-1"
                        >
                          <X size={14} /> Cambiar
                        </button>
                      </div>
                      <div className="mt-3 pt-3 border-t border-emerald-200/70 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500">Plan:</span> <span className="font-bold text-slate-800">{selectedClient.plan?.name || 'No asignado'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Tarifa V1:</span> <span className="font-black text-emerald-700">${(selectedClient.plan?.priceV1 || selectedClient.plan?.totalPrice || 0).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  );
                }

                const query = (singleModal.searchQuery || '').trim().toLowerCase();
                const matchedClients = availableClients.filter(c => {
                  if (!query) return true;
                  const name = String(c.name || '').toLowerCase();
                  const dni = String(c.dni || '').toLowerCase();
                  const phone = String(c.phone || '').toLowerCase();
                  const id = String(c.id || '');
                  return name.includes(query) || dni.includes(query) || phone.includes(query) || id === query;
                });

                return (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 flex justify-between items-center">
                      <span>Buscar Abonado (Nombre o DNI)</span>
                      {loadingClients && <span className="text-emerald-600 font-normal">Cargando abonados...</span>}
                    </label>
                    <div className="relative">
                      <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        autoFocus
                        placeholder="Escribe el nombre o DNI (ej: Davire)..."
                        value={singleModal.searchQuery}
                        onChange={e => setSingleModal(prev => ({ ...prev, searchQuery: e.target.value }))}
                        className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all"
                      />
                      {singleModal.searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSingleModal(prev => ({ ...prev, searchQuery: '' }))}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>

                    {/* Lista interactiva de resultados */}
                    <div className="mt-2 max-h-48 overflow-y-auto border border-slate-200 rounded-xl bg-white shadow-inner divide-y divide-slate-100">
                      {loadingClients ? (
                        <div className="p-4 text-center text-xs text-slate-400 font-medium">
                          Cargando lista de abonados...
                        </div>
                      ) : matchedClients.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400 font-medium">
                          No se encontraron coincidencias para "{singleModal.searchQuery}".
                        </div>
                      ) : (
                        matchedClients.slice(0, 30).map(c => (
                          <div
                            key={c.id}
                            onClick={() => setSingleModal(prev => ({ ...prev, clientId: c.id.toString(), searchQuery: '' }))}
                            className="p-3 hover:bg-emerald-50/80 transition-colors flex justify-between items-center cursor-pointer group"
                          >
                            <div>
                              <p className="font-bold text-sm text-slate-800 group-hover:text-emerald-900">
                                {c.name}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                DNI: <span className="font-semibold text-slate-700">{c.dni || 'S/D'}</span> • Plan: <span className="font-medium text-emerald-700">{c.plan?.name || 'Sin Plan'}</span>
                              </p>
                            </div>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-100/70 group-hover:bg-emerald-600 group-hover:text-white px-2.5 py-1 rounded-lg transition-all">
                              Elegir
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Período: Mes y Año */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Mes
                  </label>
                  <select
                    value={singleModal.month}
                    onChange={e => setSingleModal(prev => ({ ...prev, month: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  >
                    <option value="1">01 - Enero</option>
                    <option value="2">02 - Febrero</option>
                    <option value="3">03 - Marzo</option>
                    <option value="4">04 - Abril</option>
                    <option value="5">05 - Mayo</option>
                    <option value="6">06 - Junio</option>
                    <option value="7">07 - Julio</option>
                    <option value="8">08 - Agosto</option>
                    <option value="9">09 - Septiembre</option>
                    <option value="10">10 - Octubre</option>
                    <option value="11">11 - Noviembre</option>
                    <option value="12">12 - Diciembre</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Año
                  </label>
                  <select
                    value={singleModal.year}
                    onChange={e => setSingleModal(prev => ({ ...prev, year: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  >
                    <option value="2025">2025</option>
                    <option value="2026">2026</option>
                    <option value="2027">2027</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => setSingleModal(prev => ({ ...prev, show: false }))}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-3 rounded-xl font-bold text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading || !singleModal.clientId}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white py-3 rounded-xl font-bold text-sm shadow-md shadow-emerald-200 transition-all flex items-center justify-center gap-2"
                >
                  <UserCheck size={18} />
                  {loading ? 'Generando...' : 'Generar Deuda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
