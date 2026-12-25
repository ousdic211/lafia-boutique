self.addEventListener("notificationclick", event => {
  event.notification.close();
  const tag = String(event.notification.tag || "");
  let targetTab = "vente";
  let filter = "all";
  if (tag.startsWith("lafia-cancel")) { targetTab = "bilan"; filter = "cancel"; }
  else if (tag.startsWith("stock_")) { targetTab = "stock"; }

  event.waitUntil((async () => {
    const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clientList) {
      if ("focus" in client) {
        await client.focus();
        client.postMessage({ type: "LAFIA_OPEN_TAB", tab: targetTab, filter });
        return;
      }
    }
    if (self.clients.openWindow) {
      const url = new URL("./", self.location.origin);
      url.searchParams.set("tab", targetTab);
      await self.clients.openWindow(url.toString());
    }
  })());
});
