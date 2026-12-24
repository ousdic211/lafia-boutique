self.addEventListener("message", event => {
  const data = event.data;
  if (!data || data.type !== "LAFIA_NOTIFY") return;
  event.waitUntil(
    self.registration.showNotification(data.title || "LAFIA BOUTIQUE", {
      body: data.body || "Nouvelle mise à jour de votre boutique.",
      icon: "./IMG_7129.png",
      badge: "./IMG_7129.png"
    })
  );
});
