W0ltArduino

Tarayıcıda çalışan, Tinkercad tarzı Arduino devre tasarım ve sınıf aracı. Kurulum gerektirmez: index.html dosyasını açman yeterli.

Özellikler
Devre tasarımı
Kütüphaneden sürükle bırak ile parça ekleme
Breadboard (30 sütun, güç rayları) ve deliklere otomatik oturma
90° kırılımlı, renk seçilebilen kablolar
Büyütülmüş bağlantı noktaları ve pin adı ipucu
Geri al / yinele, döndürme, çoğaltma, JSON kaydet / yükle
Simülasyon
Kablo, breadboard rayı, buton ve anahtar bağlantılarını çözen ağ çözücü
Seri direnç toplama, LED akımı, aşırı akımda yanma, kısa devre uyarısı
LED, ampul, DC motor ve pil desteği
Sınıf modu (P2P)
Odayı oluşturan kişi tek öğretmendir
Öğrenciler oda kodu ve okul numarasıyla katılır
Öğretmen istediği zaman öğrenci çalışmasını çekip açar
Kullanım
Depoyu indir: Code → Download ZIP
index.html dosyasını güncel bir tarayıcıda aç.
Sınıf modu için P2P düğmesini kullan (internet gerekir).

GitHub Pages: Settings → Pages → Deploy from a branch → main / (root)

Sık kullanılan kısayollar
Tuş	İşlev
F5 / Ctrl+Enter	Çalıştır / durdur
K	Kod paneli
R / Delete	Döndür / sil
Ctrl+D	Çoğalt
Ctrl+Z / Ctrl+Y	Geri al / yinele
? / F1	Tüm kısayollar
Bilinen sınırlar
Kod gerçek bir Arduino derleyicisiyle çalışmaz. Yalnızca basit digitalWrite, delay ve Serial.println kalıpları taklit edilir.
Paralel dirençlerde eşdeğer direnç hesaplanmaz.
Diyot, kondansatör, transistör, TMP36, PIR, röle ve 7 segment şimdilik görseldir.
Sınıf modu PeerJS'in herkese açık sunucusuna bağlıdır; okul numarası doğrulanmaz.
Dosyalar
Dosya	Açıklama
index.html	Uygulamanın tamamı
config.js	Tema ve bağlantı ayarları
.nojekyll	GitHub Pages uyumluluğu
Teknolojiler

HTML, CSS, JavaScript, SVG, WebRTC (PeerJS)