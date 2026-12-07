-- Deactivate Bucherer FR product URLs that redirect to a collection page (watch not sold
-- by Bucherer France), checked 7 Dec 2026. Remote load: once, with Paul's go-ahead.
UPDATE reference_price_urls SET active = 0,
       notes = 'Bucherer FR redirects to the collection page (not sold there), checked 2026-12-07',
       updated_at = datetime('now')
 WHERE market_code = 'FR' AND source = 'retailer:www.bucherer.com' AND url IN (
   'https://www.bucherer.com/fr/en/watches/breguet/marine/1318-348-1.html',
   'https://www.bucherer.com/fr/en/watches/breguet/la-marine/1307-616-1.html',
   'https://www.bucherer.com/fr/en/watches/breguet/classique/1443-425-6.html',
   'https://www.bucherer.com/fr/en/watches/breguet/classique/1297-545-8.html',
   'https://www.bucherer.com/fr/en/watches/breguet/classique/1372-272-6.html',
   'https://www.bucherer.com/fr/en/watches/breguet/classique/1442-376-0.html',
   'https://www.bucherer.com/fr/en/watches/breguet/type-xx-xxi-xxii/1432-615-9.html',
   'https://www.bucherer.com/fr/en/watches/breguet/tradition/1458-571-2.html',
   'https://www.bucherer.com/fr/en/watches/breguet/tradition/1458-570-1.html',
   'https://www.bucherer.com/fr/en/watches/breguet/reine-de-naples/1370-635-5.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1297-194-5.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1298-147-2.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1274-323-0.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1434-311-4.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1430-968-3.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/fifty-fathoms/1435-580-7.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/villeret/1441-953-7.html',
   'https://www.bucherer.com/fr/en/watches/blancpain/women/1295-364-7.html');
