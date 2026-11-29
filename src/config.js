// ─── OTEL BİLGİLERİ ─── Buradaki değerleri otelin gerçek bilgileriyle güncelleyin.
export const HOTEL = {
  name: 'CD Royale Hotel',
  city: 'Aydın',
  // Resepsiyonun normal telefon numarası (internet yoksa yedek arama için)
  phone: '+90 256 000 00 00',
  wifi: { name: 'SUPERONLINE_Wi-Fi_E010_Plus_5G', password: '2KtEhRdh34' },
  breakfast: '10:00 – 12:30',
  checkout: '12:00',
};

// ─── RESEPSİYON GİRİŞİ ───
// Uygulamadaki "Resepsiyon" düğmesiyle personel bu şifreyle girer.
// Firebase'de STAFF_EMAIL adresiyle, şifresi (STAFF_PASSWORD_PREFIX + PIN) olan bir kullanıcı açılır.
// Örn. PIN 123 ise Firebase şifresi: CDRoyale-123   (Firebase en az 6 karakter istediği için önek var)
export const STAFF_PIN_DEMO = '123';
// Hesapsız (P2P) sürümde resepsiyon tabletinin sabit bağlantı adı — otele özel, tahmin edilmesi zor olsun
export const HUB_ID = 'cdroyale-aydin-resepsiyon-7k3q9x';
export const STAFF_EMAIL = 'resepsiyon@cdroyale.app';
export const STAFF_PASSWORD_PREFIX = 'CDRoyale-';

// ─── FIREBASE ─── Firebase Console > Proje ayarları > Web uygulaması bölümünden kopyalayın.
export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

// ─── SESLİ ARAMA SUNUCULARI ───
// STUN çoğu ağda yeterlidir. Otel Wi-Fi'ı / mobil veri arkasında bağlantı kurulamazsa
// bir TURN sunucusu ekleyin (ör. Metered, Twilio, kendi coturn sunucunuz).
export const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  // { urls: 'turn:turn.ornek.com:3478', username: 'kullanici', credential: 'sifre' },
];

export const REQUEST_CATEGORIES = [
  { id: 'towel', icon: '🧺' },
  { id: 'cleaning', icon: '🧹' },
  { id: 'roomservice', icon: '🍽️' },
  { id: 'technical', icon: '🔧' },
  { id: 'minibar', icon: '🥤' },
  { id: 'taxi', icon: '🚕' },
  { id: 'latecheckout', icon: '🕐' },
  { id: 'other', icon: '💬' },
];
