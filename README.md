# CD Royale Hotel Aydın — Misafir Uygulaması + Resepsiyon Paneli

**Misafir (Android uygulaması):** oda no + isimle giriş, resepsiyonla canlı sohbet, kameradan/galeriden fotoğraf gönderme,
hızlı talepler (havlu, temizlik, oda servisi, arıza…) ve durum takibi, **uygulama içi sesli arama**, otel bilgileri. Türkçe / İngilizce.

**Resepsiyon paneli (tablet / bilgisayar tarayıcısı):** tüm odaların sohbetleri, okunmamış sayıları, talep panosu
(Yeni → İşlemde → Tamamlandı), fotoğrafları büyütme, gelen aramayı cevaplama ve misafiri odasından arama, yeni mesajda bildirim sesi.

Teknoloji: React + Vite, Firebase (Auth, Firestore, Storage, Hosting), WebRTC (ses), Capacitor (Android).

---

## 1. Bilgisayarda ilk kurulum

Gerekenler: **Node.js 20+**, **Android Studio** (içindeki JDK 17 ve Android SDK ile).

```bash
npm install
npm run dev          # tarayıcıda dener: http://localhost:5173  (panel: http://localhost:5173/#/panel)
```

Firebase ayarı girilmeden uygulama **demo modunda** çalışır (veriler yalnızca o tarayıcıda tutulur).

## 2. Firebase projesini kur (canlı çalışması için)

1. https://console.firebase.google.com → **Proje ekle** (ör. `cdroyale-aydin`).
2. **Build > Authentication > Sign-in method**: `Anonymous` ve `Email/Password` açın.
3. **Build > Firestore Database** → oluştur (bölge: `europe-west3` Frankfurt önerilir).
4. **Build > Storage** → oluştur (fotoğraflar için; Blaze planı gerekebilir, düşük kullanımda ücretsiz kotada kalır).
5. **Proje ayarları > Genel > Uygulamalarınız > Web (</>)** → kayıt edin, çıkan `firebaseConfig` değerlerini
   `src/config.js` içindeki `FIREBASE_CONFIG` alanına yapıştırın.
6. `src/config.js` içindeki `HOTEL` bilgilerini (telefon, Wi-Fi, kahvaltı saatleri) güncelleyin.
7. Güvenlik kurallarını ve paneli yayınlayın:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add            # projeyi seçin
   npm run build
   firebase deploy               # kurallar + panel (Hosting)
   ```
   Panel adresi: `https://<proje-id>.web.app/#/panel`

### Resepsiyon girişi (şifre: 123)
Uygulamada sol üst köşedeki **🛎️ Resepsiyon** düğmesine basılıp şifre girilince resepsiyon paneli açılır.
Misafir "Resepsiyonu ara"ya basınca arama, panelin açık olduğu tüm cihazlarda çalar.

Firebase'de bir kez kurulması gerekir:
1. **Authentication > Users > Add user** → e-posta: `resepsiyon@cdroyale.app`, şifre: `CDRoyale-123`
   (Firebase en az 6 karakter istediği için önüne `CDRoyale-` eklenir; personel yine sadece **123** yazar.)
2. Oluşan **User UID**'yi kopyalayın → **Firestore > Koleksiyon başlat** → koleksiyon: `staff`, belge kimliği: *o UID*, alan: `name` = `Resepsiyon`.
3. Şifreyi değiştirmek için Firebase'de bu kullanıcının şifresini `CDRoyale-<yeni şifre>` yapın.

⚠️ 123 kolay tahmin edilir; bu şifreyle tüm misafir mesajları görülebilir. Canlıya çıkarken daha uzun bir şifreye geçin.

## 3. Android uygulamasını oluştur

```bash
npm run android:init     # android/ klasörünü oluşturur, mikrofon + kamera izinlerini ekler (bir kez)
npm run android:sync     # her kod değişikliğinden sonra
npm run android:open     # Android Studio'da açar → ▶ Run ile telefonda dene
```

Uygulama simgesi: `npx @capacitor/assets generate` ile `assets/icon.png` (1024×1024) dosyasından üretilebilir —
otelin resmi logosunu kullanın.

## 4. Play Store'a yükleme

1. Android Studio → **Build > Generate Signed App Bundle** → yeni bir *keystore* oluşturun (**dosyayı ve şifresini kaybetmeyin**).
2. https://play.google.com/console → geliştirici hesabı (tek seferlik 25 $). Mümkünse hesabı **otel adına** açın.
3. **Uygulama oluştur** → `.aab` dosyasını yükleyin. Gerekenler: kısa/uzun açıklama, ekran görüntüleri, 512×512 simge,
   **gizlilik politikası URL'si** (isim, oda no, mesaj, fotoğraf ve mikrofon kullanımı açıklanmalı), veri güvenliği formu, içerik derecelendirmesi.
4. Yeni kişisel hesaplarda Google, yayından önce **en az 12 test kullanıcısıyla 14 gün kapalı test** isteyebilir — personeli test kullanıcısı yapın.

## 5. Bilinmesi gerekenler

- **Sesli arama** WebRTC ile doğrudan cihazlar arasında kurulur. Çoğu Wi-Fi/mobil ağda STUN yeterlidir; bağlantı
  kurulamayan durumlar olursa `src/config.js` → `ICE_SERVERS` içine bir **TURN sunucusu** ekleyin.
- Aramanın çalması için **panelin açık** olması gerekir; misafir tarafında uygulama açıkken arama gelir.
- **Uygulama kapalıyken bildirim** (yeni mesaj / arama) için sonraki adım: Firebase Cloud Messaging +
  `@capacitor/push-notifications` + küçük bir Cloud Function.
- İnternet yoksa misafir, arama ekranındaki **"Telefonla ara"** ile resepsiyonun normal numarasını arayabilir.
- KVKK: misafir verileri (isim, oda, mesaj, fotoğraf) Firebase'de tutulur; aydınlatma metnini otelle birlikte hazırlayın.

## Dosya yapısı

```
src/config.js              Otel bilgileri, Firebase ayarı, talep kategorileri
src/i18n.js                Türkçe / İngilizce metinler
src/backend/firebase.js    Canlı arka uç (Firestore, Storage, Auth)
src/backend/demo.js        Firebase'siz demo arka uç
src/call/CallProvider.jsx  Sesli arama (WebRTC + zil + arama ekranı)
src/guest/GuestApp.jsx     Misafir ekranları
src/panel/PanelApp.jsx     Resepsiyon paneli (#/panel)
firestore.rules, storage.rules   Güvenlik kuralları
```
