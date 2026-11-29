import { useSyncExternalStore } from 'react';

const dict = {
  tr: {
    welcome: 'Hoş geldiniz',
    welcomeSub: 'Konaklamanız boyunca resepsiyon bir dokunuş uzağınızda.',
    yourName: 'Adınız Soyadınız',
    roomNo: 'Oda numarası',
    start: 'Başla',
    fillAll: 'Lütfen adınızı ve oda numaranızı girin.',
    room: 'Oda',
    chat: 'Resepsiyona yaz',
    chatSub: 'Canlı mesajlaşma',
    call: 'Resepsiyonu ara',
    callSub: 'Uygulama içi sesli arama',
    requests: 'Taleplerim',
    newRequest: 'Hızlı talep',
    info: 'Otel bilgileri',
    breakfast: 'Kahvaltı',
    checkout: 'Çıkış saati',
    wifi: 'Wi-Fi',
    password: 'Şifre',
    typeMessage: 'Mesajınızı yazın…',
    send: 'Gönder',
    camera: 'Kamera',
    gallery: 'Galeri',
    note: 'Not ekleyin (isteğe bağlı)',
    addPhoto: 'Fotoğraf ekle',
    sendRequest: 'Talebi gönder',
    requestSent: 'Talebiniz resepsiyona iletildi.',
    noRequests: 'Henüz talebiniz yok.',
    noMessages: 'Resepsiyona merhaba deyin — size hemen dönüş yapacağız.',
    status_new: 'Alındı',
    status_progress: 'İşlemde',
    status_done: 'Tamamlandı',
    cat_towel: 'Havlu / Çarşaf',
    cat_cleaning: 'Oda temizliği',
    cat_roomservice: 'Oda servisi',
    cat_technical: 'Teknik arıza',
    cat_minibar: 'Minibar',
    cat_taxi: 'Taksi',
    cat_latecheckout: 'Geç çıkış',
    cat_other: 'Diğer',
    calling: 'Aranıyor…',
    incoming: 'Gelen arama',
    connected: 'Bağlandı',
    connecting: 'Bağlanıyor…',
    ended: 'Arama sona erdi',
    declined: 'Arama cevaplanmadı',
    answer: 'Cevapla',
    decline: 'Reddet',
    hangup: 'Kapat',
    mute: 'Sessiz',
    speaker: 'Hoparlör',
    micError: 'Mikrofona erişilemedi. Lütfen mikrofon iznini verin.',
    peerOffline: 'Karşı taraf şu an bağlı değil.',
    online: 'Resepsiyon bağlı',
    offlineBanner: 'Resepsiyona bağlanılıyor… Mesajlarınız bağlantı kurulunca iletilecek.',
    callUnsupported: 'Sesli arama bu test sayfasında çalışmaz; gerçek uygulamada çalışır.',
    fallbackCall: 'Telefonla ara',
    back: 'Geri',
    logout: 'Çıkış yap',
    reception: 'Resepsiyon',
    photo: 'Fotoğraf',
    sending: 'Gönderiliyor…',
  },
  en: {
    welcome: 'Welcome',
    welcomeSub: 'Reception is one tap away during your stay.',
    yourName: 'Full name',
    roomNo: 'Room number',
    start: 'Start',
    fillAll: 'Please enter your name and room number.',
    room: 'Room',
    chat: 'Message reception',
    chatSub: 'Live chat',
    call: 'Call reception',
    callSub: 'In-app voice call',
    requests: 'My requests',
    newRequest: 'Quick request',
    info: 'Hotel info',
    breakfast: 'Breakfast',
    checkout: 'Check-out',
    wifi: 'Wi-Fi',
    password: 'Password',
    typeMessage: 'Type your message…',
    send: 'Send',
    camera: 'Camera',
    gallery: 'Gallery',
    note: 'Add a note (optional)',
    addPhoto: 'Add photo',
    sendRequest: 'Send request',
    requestSent: 'Your request has been sent to reception.',
    noRequests: 'No requests yet.',
    noMessages: 'Say hello to reception — we will reply right away.',
    status_new: 'Received',
    status_progress: 'In progress',
    status_done: 'Done',
    cat_towel: 'Towels / Linen',
    cat_cleaning: 'Room cleaning',
    cat_roomservice: 'Room service',
    cat_technical: 'Technical issue',
    cat_minibar: 'Minibar',
    cat_taxi: 'Taxi',
    cat_latecheckout: 'Late check-out',
    cat_other: 'Other',
    calling: 'Calling…',
    incoming: 'Incoming call',
    connected: 'Connected',
    connecting: 'Connecting…',
    ended: 'Call ended',
    declined: 'No answer',
    answer: 'Answer',
    decline: 'Decline',
    hangup: 'Hang up',
    mute: 'Mute',
    speaker: 'Speaker',
    micError: 'Microphone unavailable. Please allow microphone access.',
    peerOffline: 'The other side is not connected right now.',
    online: 'Reception connected',
    offlineBanner: 'Connecting to reception… Your messages will be delivered once connected.',
    callUnsupported: 'Voice calls are not available on this test page; they work in the real app.',
    fallbackCall: 'Call by phone',
    back: 'Back',
    logout: 'Log out',
    reception: 'Reception',
    photo: 'Photo',
    sending: 'Sending…',
  },
};

let lang = (() => {
  try { return localStorage.getItem('lang') || (navigator.language?.startsWith('tr') ? 'tr' : 'en'); }
  catch { return 'tr'; }
})();
const subs = new Set();
const applyHtmlLang = () => { try { document.documentElement.lang = lang; } catch {} };
applyHtmlLang();

export function setLang(l) {
  lang = l;
  try { localStorage.setItem('lang', l); } catch {}
  applyHtmlLang();
  subs.forEach((f) => f());
}
export function useLang() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => lang);
}
export function t(key) {
  return dict[lang]?.[key] ?? dict.tr[key] ?? key;
}
// Panel her zaman Türkçe
export function tr(key) {
  return dict.tr[key] ?? key;
}
