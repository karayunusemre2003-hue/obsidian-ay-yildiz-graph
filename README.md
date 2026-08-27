# Ay-Yıldız Grafik

Obsidian vault'undaki notları veya bağlantıları değiştirmeden, grafiği ayrı bir kırmızı-beyaz ay-yıldız görünümünde gösteren yerel eklenti.

[English](#english) · [Türkçe](#türkçe)

## English

Ay-Yıldız Graph arranges an Obsidian vault as a red crescent and a white star
without changing Markdown files, links, or the built-in Graph View settings.

### Features

- Places the largest connected component inside a five-pointed star.
- Places smaller components and orphan notes inside a crescent.
- Keeps the two shapes visually separate while preserving link data.
- Supports zoom, pan, hover labels, and click-to-open.
- Makes no network requests and collects no telemetry.

### Installation

1. Download `ay-yildiz-graph.zip` from the latest GitHub release.
2. Extract it into your vault's `.obsidian/plugins/` directory.
3. Reload Obsidian.
4. Enable **Ay-Yıldız Graph** under **Settings → Community plugins**.

## Türkçe

### Özellikler

- En büyük bağlı not kümesini beş köşeli yıldız olarak düzenler.
- Diğer kümeleri ve bağlantısız notları hilal olarak düzenler.
- Türk kırmızısı hilal ve sıcak beyaz yıldız renkleri kullanır.
- Yakınlaştırma, sürükleme, hover etiketi ve nota tıklayarak açmayı destekler.
- Vault içeriğine ve Obsidian'ın mevcut Grafik Görünümü ayarlarına yazmaz.

## Güvenlik sınırı

- Markdown dosyalarına yazmaz.
- Mevcut `.obsidian/graph.json` ayarını değiştirmez.
- Obsidian'ın normal Grafik Görünümü'nü değiştirmez.
- Eklenti kapatıldığında yalnızca kendi sekmesi kapanır.

## Yerleşim

- En büyük bağlı not kümesi yıldızın içine yerleşir.
- Diğer kümeler ve bağlantısız notlar hilali oluşturur.
- Hilal Türk kırmızısı (`#E30A17`), yıldız sıcak beyazdır.
- Mevcut bağlantı çizgileri korunur.
- Şekillerin birleşik görünmemesi için hilal ile yıldız arasındaki çapraz çizgiler yalnızca bu görünümde gizlenir; not bağlantıları değişmez.
- Noktaya tıklamak ilgili notu açar; sürükleme ve yakınlaştırma desteklenir.

## Kurulum

1. GitHub Releases sayfasındaki son `ay-yildiz-graph.zip` dosyasını indirin.
2. Arşivi vault içindeki `.obsidian/plugins/` klasörüne çıkarın.
3. Obsidian'ı yeniden başlatın veya eklentileri yeniden yükleyin.
4. **Ayarlar → Topluluk Eklentileri → Ay-Yıldız Grafik** yolundan etkinleştirin.

Geliştirici kurulumu için bu depodaki `manifest.json`, `main.js` ve `styles.css`
dosyalarını `.obsidian/plugins/ay-yildiz-graph/` klasörüne kopyalamak yeterlidir.

## Kullanım

Eklenti etkinleştirildiğinde **Ay-Yıldız Grafik** sekmesi otomatik açılır. Daha
sonra sol şeritteki yıldız simgesinden veya Komut Paleti'ndeki
**Grafik görünümünü aç** komutundan tekrar açabilirsiniz.

## Gizlilik

Eklenti ağ bağlantısı kurmaz, telemetri toplamaz ve Markdown dosyalarına yazmaz.
Yalnızca Obsidian'ın bellekte tuttuğu dosya ve bağlantı listesini okur.

## Lisans

[MIT](LICENSE)
