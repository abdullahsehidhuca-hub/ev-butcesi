import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Uygulama kaydı (src/v3/karaKutuTarayici.js) geliştirme sunucusunda (npm run dev, npm run ios:canli) her satırı buraya gönderir;
// satırlar Mac'te logs/kara-kutu/<gün>.jsonl dosyasına eklenir (git'e girmez). Okuma: node scripts/kayit-incele.mjs --dakika 20
function karaKutuSunucusu() {
  const klasor = join(dirname(fileURLToPath(import.meta.url)), "logs", "kara-kutu");
  return {
    name: "kara-kutu-sunucusu",
    configureServer(server) {
      server.middlewares.use("/__kara-kutu", (req, res) => {
        if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
        let govde = "";
        req.on("data", c => { govde += c; if (govde.length > 2e6) req.destroy(); });
        req.on("end", () => {
          try {
            mkdirSync(klasor, { recursive: true });
            appendFileSync(join(klasor, `${new Date().toLocaleDateString("sv-SE")}.jsonl`), govde.trim() + "\n", "utf8");
            res.statusCode = 204;
          } catch { res.statusCode = 500; }
          res.end();
        });
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), karaKutuSunucusu()],
  // Uygulama kaydına hangi derlemenin yazdığı girer (TestFlight derlemelerini ayırt etmek için).
  define: {
    __DERLEME__: JSON.stringify(new Date().toISOString().slice(0, 16))
  },
  server: {
    port: 5180
  },
  build: {
    rollupOptions: {
      output: {
        // Kütüphaneler ayrı parçalarda: iki arayüz de aynı dosyaları paylaşır ve uygulama
        // güncellendiğinde değişmeyen kütüphane dosyaları tarayıcı önbelleğinden gelir.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("/firebase/") || id.includes("/@firebase/")) return "firebase";
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) return "react";
          if (id.includes("/papaparse/")) return "papaparse";
        }
      }
    }
  }
});
