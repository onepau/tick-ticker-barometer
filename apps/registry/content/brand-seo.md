# Brand SEO texts

One entry per brand with registry status `active`. This is the file to edit: change the wording, add keywords or add a new brand at the bottom. Last refreshed on 14 December 2026 against the live registry: 200 active brands. Only entries with `status: reviewed` appear on the site: their title, description and text replace the defaults on `/brand/<slug>` after the next deploy. `written` and `stub` entries are never shown, so edit those freely.

## How to edit

- Each entry starts with `## <slug>`. The slug must match the brand slug in the registry (`/brand/<slug>`).
- `title` is the page title (aim for 60 characters or fewer). `description` is the meta description (aim for 155 characters or fewer; the first sentence of the text works well).
- `keywords` is a comma-separated list for your own reference and for schema markup. Search engines ignore the meta keywords tag, so do not rely on it.
- `status` is `written` (drafted, ready for your review) or `stub` (registry facts only, needs real copy). Set it to `reviewed` once you have checked the facts: that is what publishes it.
- The text below the fields is the body: plain paragraphs, with a blank line between paragraphs.
- A line starting with `### ` is a subheading. When it ends with a question mark, it and the paragraphs under it also go into the page's FAQ structured data, so write the first sentence below it as a direct answer.
- The first mention of another brand in the file is linked to that brand's page automatically.

## How to add a brand

Copy this block to the end of the file and fill it in:

```
## brand-slug

- name: Brand name
- title: Brand name watches: history and key facts
- description: One or two sentences, 155 characters or fewer.
- keywords: brand name, key model, city
- status: stub

Body text.
```

## Accuracy note

Texts marked `written` were drafted from general horological knowledge and the registry facts. Please check names, dates and ownership before publishing, especially group ownership, which changes. Stubs use only registry data (founding year, city and country).

On 16 December 2026 the 20 largest brands (Rolex, Omega, Patek Philippe, Audemars Piguet, Cartier, Vacheron Constantin, TAG Heuer, Breitling, IWC Schaffhausen, Jaeger-LeCoultre, Panerai, Tudor, Longines, A. Lange & Söhne, Richard Mille, Grand Seiko, Zenith, Breguet, Blancpain and Tissot) were expanded to about 300 words each, with ownership and recent facts checked against current sources. Dates and firsts still deserve a final check before you mark them reviewed.

## Registry issues spotted

- Duplicates: `baume-mercier` and `baume-et-mercier`; `bovet-1822` and `bovet-fleurier`; `kross`, `kross-studio` and `marco-tedeschi`; `vostok` and `vostok-europe` are separate brands.
- Not watch brands, so probably not `active`: `seal` (Geneva Seal hallmark), `the-school-of-watchmaking` (school), `the-swatch-group`, `eta`, `ronda`, `lemania` and `vaucher-fleurier` (group or movement makers), `femtoprint`, `modules-technologies` and `les-reveils-bayard` (clocks and components).
- Likely not active: `dueber-hampden-company` (historic American company) and `hyderabad-allwyn-limited`.
- Newly active brands with no facts: most of the 43 brands set to `active` on 8 to 11 December have only a name, so they are stubs. Add founding year, city and country to the registry, or write the entry by hand.
- Facts to check in the registry: `candino` shows country ES with a Biel/Bienne city; `hamilton` shows country US with a Biel/Bienne city.

## 11i11-saat

- name: 11I11 Saat
- title: 11I11 Saat watches: history and key facts
- description: 11I11 Saat watch brand: key facts from the Tick Ticker registry.
- keywords: 11i11 saat, 11i11 saat watches
- status: stub

11I11 Saat is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## 1776-atelier

- name: 1776 Atelier
- title: 1776 Atelier watches: history and key facts
- description: 1776 Atelier watch brand: key facts from the Tick Ticker registry.
- keywords: 1776 atelier, 1776 atelier watches
- status: stub

1776 Atelier is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## 88-rue-du-rhone

- name: 88 RUE DU RHONE
- title: 88 RUE DU RHONE watches: history and key facts
- description: 88 RUE DU RHONE watch brand: key facts from the Tick Ticker registry.
- keywords: 88 rue du rhone, 88 rue du rhone watches
- status: stub

88 RUE DU RHONE is a watch brand founded in 2012 and based in La Chaux-de-Fonds, Switzerland.

## a-lange-sohne

- name: A. Lange & Söhne
- title: A. Lange & Söhne watches: history and key models
- description: A. Lange & Söhne, founded in Glashütte in 1845 and revived in 1990, makes the Lange 1, the Datograph and the Zeitwerk, all finished by hand.
- keywords: a. lange & söhne, lange 1, datograph, zeitwerk, saxonia, odysseus, 1815, glashütte, german watchmaking
- status: reviewed

### When was A. Lange & Söhne founded?

A. Lange & Söhne was founded in 1845 by Ferdinand Adolph Lange, a Dresden watchmaker who set up a workshop in Glashütte, a poor mining town in Saxony, with backing from the state. He trained local apprentices and laid the foundations of the German watch industry. Lange introduced metric measurements to watchmaking and features that became Glashütte signatures, such as the three-quarter plate.

The company prospered for a century under Lange's sons and grandsons and made some of the finest pocket watches of its time. On the last day of the Second World War, the factory was bombed, and in 1948 it was expropriated by the East German state and merged into a collective. The Lange name disappeared.

### When was A. Lange & Söhne refounded?

After reunification, Walter Lange, the founder's great-grandson, re-registered the company on 7 December 1990 with Günter Blümlein, a German watch industry executive. In 1994 they presented the first four watches of the new era. Among them was the Lange 1, with its off-centre dial and outsize date, which has become one of the most recognisable modern watch designs.

Other milestones followed: the Datograph flyback chronograph of 1999, the Zeitwerk with jumping digital hours and minutes of 2009, and the Odysseus sports watch of 2019. The 1815 and Saxonia collections cover classic designs, and the brand makes grand complications such as the Grand Complication and the Triple Split.

### Who owns A. Lange & Söhne?

The Richemont group acquired A. Lange & Söhne in 2000 as part of its cash buyout of Les Manufactures Horlogères SA (LMH) from Mannesmann AG.

### What makes A. Lange & Söhne's finishing special?

Lange is known for its finishing. Its movements use untreated German silver plates, hand-engraved balance cocks and screwed gold chatons, and every movement is assembled twice: once to adjust it, then dismantled, cleaned and reassembled. The brand has belonged to Richemont since 2000 and makes only a few thousand watches a year, which keeps its watches scarce and prices high.

### Does Tick Ticker track A. Lange & Söhne prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Lange makes only a few thousand watches a year, so availability can matter as much as list price.

## accutron

- name: Accutron
- title: Accutron watches: history and key facts
- description: Accutron is the watch brand that Bulova launched in 1960 around a tuning-fork movement, which hums at 360 hertz instead of ticking.
- keywords: accutron, spaceview, tuning fork watch, bulova accutron
- status: written

Accutron is the watch brand that Bulova launched in 1960 around a tuning-fork movement, which hums at 360 hertz instead of ticking. Its Spaceview model, which shows the electronics through a transparent dial, became a design classic. Accutron now sells as a brand in its own right within the Citizen group.

## adam-benedict

- name: Adam Benedict
- title: Adam Benedict watches: history and key facts
- description: Adam Benedict watch brand: key facts from the Tick Ticker registry.
- keywords: adam benedict, adam benedict watches
- status: stub

Adam Benedict is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## adriatica

- name: Adriatica
- title: Adriatica watches: history and key facts
- description: Adriatica watch brand: key facts from the Tick Ticker registry.
- keywords: adriatica, adriatica watches
- status: stub

Adriatica is a watch brand founded in 1931 and based in Minusio, Switzerland.

## agelocer

- name: Agelocer
- title: Agelocer watches: history and key facts
- description: Agelocer watch brand: key facts from the Tick Ticker registry.
- keywords: agelocer, agelocer watches
- status: stub

Agelocer is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## akhor

- name: Akhor
- title: Akhor watches: history and key facts
- description: Akhor watch brand: key facts from the Tick Ticker registry.
- keywords: akhor, akhor watches
- status: stub

Akhor is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## alcadus

- name: Alcadus
- title: Alcadus watches: history and key facts
- description: Alcadus watch brand: key facts from the Tick Ticker registry.
- keywords: alcadus, alcadus watches
- status: stub

Alcadus is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## alexis-garin

- name: Alexis Garin
- title: Alexis Garin watches: history and key facts
- description: Alexis Garin watch brand: key facts from the Tick Ticker registry.
- keywords: alexis garin, alexis garin watches
- status: stub

Alexis Garin is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## alpina

- name: Alpina
- title: Alpina watches: history and key facts
- description: Alpina is a Swiss watch brand founded in 1883 and known for the Alpiner 4 and the Startimer pilot watch.
- keywords: alpina, alpiner 4, startimer, swiss sports watch
- status: reviewed

Alpina is a Swiss watch brand founded in 1883 and known for the Alpiner 4 and the Startimer pilot watch. It is part of the Citizen group through Frédérique Constant and sells automatic sports watches with a Swiss-made label.

## alto

- name: Alto
- title: Alto watches: history and key facts
- description: Alto watch brand: key facts from the Tick Ticker registry.
- keywords: alto, alto watches
- status: stub

Alto is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## amy-eujeny

- name: Amy Eujeny
- title: Amy Eujeny watches: history and key facts
- description: Amy Eujeny watch brand: key facts from the Tick Ticker registry.
- keywords: amy eujeny, amy eujeny watches
- status: stub

Amy Eujeny is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## andersen

- name: Andersen Genève
- title: Andersen Genève watches: history and key facts
- description: Andersen Genève is the Geneva watchmaker established by Svend Andersen, a founder member of the Académie Horlogère des Créateurs Indépendants (AHCI).
- keywords: andersen genève, svend andersen, independent watchmaker, ahci, world time
- status: reviewed

Andersen Genève is the Geneva watchmaker established by Svend Andersen, a founder member of the Académie Horlogère des Créateurs Indépendants (AHCI). The house is known for complicated watches, including world-time and perpetual-calendar models, made in small numbers and often in collaboration with other independents.

## anonimo

- name: Anonimo
- title: Anonimo watches: history and key facts
- description: Anonimo is an Italian watch brand founded in Florence in 1997 by former Panerai watchmakers.
- keywords: anonimo, nautilo, militare, italian watches, dive watch
- status: written

Anonimo is an Italian watch brand founded in Florence in 1997 by former Panerai watchmakers. It is known for robust dive watches such as the Nautilo and the Militare, built with large cases and cushion shapes.

## aquastar

- name: Aquastar
- title: Aquastar watches: history and key facts
- description: Aquastar is a Swiss dive watch brand founded in 1962 in Biel/Bienne.
- keywords: aquastar, benthos, deepstar, vintage dive watch
- status: written

Aquastar is a Swiss dive watch brand founded in 1962 in Biel/Bienne. Its vintage models, such as the Benthos and the Deepstar, are admired by collectors, and the brand has since been revived.

## armin-strom

- name: Armin Strom
- title: Armin Strom watches: history and key facts
- description: Armin Strom watch brand: key facts from the Tick Ticker registry.
- keywords: armin strom, armin strom watches
- status: stub

Armin Strom is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## arnold-son

- name: Arnold & Son
- title: Arnold & Son watches: history and key facts
- description: Arnold & Son is a Swiss watch brand based in La Chaux-de-Fonds and named after John Arnold, the eighteenth-century London chronometer maker.
- keywords: arnold & son, john arnold, tourbillon, la chaux-de-fonds
- status: written

Arnold & Son is a Swiss watch brand based in La Chaux-de-Fonds and named after John Arnold, the eighteenth-century London chronometer maker. It is known for the Royal Collection and for models with a high-precision tourbillon and moon-phase complications.

## artya

- name: ArtyA
- title: ArtyA watches: history and key facts
- description: ArtyA watch brand: key facts from the Tick Ticker registry.
- keywords: artya, artya watches
- status: stub

ArtyA is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## audemars-piguet

- name: Audemars Piguet
- title: Audemars Piguet watches: history and the Royal Oak
- description: Audemars Piguet is a family-controlled manufacture founded in Le Brassus in 1875 and known for the Royal Oak, the first luxury steel sports watch.
- keywords: audemars piguet, royal oak, royal oak offshore, royal oak concept, code 11.59, le brassus, vallée de joux
- status: reviewed

### When was Audemars Piguet founded?

Audemars Piguet was founded in 1875 in Le Brassus, in the Vallée de Joux, Switzerland, by two young watchmakers, Jules Louis Audemars and Edward Auguste Piguet. The valley was already a centre of complicated movement making, and the firm specialised from the start in complications: minute repeaters, perpetual calendars and chronographs. In 1892 it made one of the first minute-repeating wristwatches.

### What is the Audemars Piguet Royal Oak?

The company's identity changed in 1972 with the Royal Oak. Designed by Gérald Genta and launched at the Basel watch fair, it was a luxury sports watch in steel with an octagonal bezel held by eight visible screws, an integrated bracelet and a tapisserie dial. It cost more than many gold watches of the time and was received with scepticism, but it created a category that brands across the industry have since adopted.

The Royal Oak Offshore of 1993, larger and bolder, opened the brand to a younger audience, and the Royal Oak Concept line has carried its most experimental engineering. In 2019 the house introduced Code 11.59, a round collection built on new in-house movements, which now includes complications such as flying tourbillons and perpetual calendars.

### Who owns Audemars Piguet?

Audemars Piguet is one of the few Swiss manufactures still controlled by its founding families, the Audemars and the Piguets. It opened the Musée Atelier Audemars Piguet in Le Brassus in 2020, a spiral glass building designed by the Danish studio BIG that sits beside the original workshop. The company celebrated its 150th anniversary in 2025.

The brand also holds a minority stake in Richard Mille and has gradually moved its distribution towards its own boutiques and lounges. As with Patek Philippe and Rolex, demand for steel Royal Oak models often exceeds supply, so prices on the secondary market can differ sharply from the list prices recorded here.

### Does Tick Ticker track Audemars Piguet prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. For the steel Royal Oak in particular, list price and market price can be very different, which is why official list prices are a useful reference point.

## auricoste

- name: Auricoste
- title: Auricoste watches: history and key facts
- description: Auricoste watch brand: key facts from the Tick Ticker registry.
- keywords: auricoste, auricoste watches
- status: stub

Auricoste is a watch brand founded in 1854 and based in Paris, France.

## b-r-m-chronographes

- name: B.R.M Chronographes
- title: B.R.M Chronographes watches: history and key facts
- description: B.R.M Chronographes watch brand: key facts from the Tick Ticker registry.
- keywords: b.r.m chronographes, b.r.m chronographes watches
- status: stub

B.R.M Chronographes is a watch brand founded in 2003 and based in Magny-en-Vexin, France.

## ba111od

- name: BA111OD
- title: BA111OD watches: history and key facts
- description: BA111OD watch brand: key facts from the Tick Ticker registry.
- keywords: ba111od, ba111od watches
- status: stub

BA111OD is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## backes-strauss

- name: Backes & Strauss
- title: Backes & Strauss watches: history and key facts
- description: Backes & Strauss watch brand: key facts from the Tick Ticker registry.
- keywords: backes & strauss, backes & strauss watches
- status: stub

Backes & Strauss is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## bamford

- name: Bamford
- title: Bamford watches: history and key facts
- description: Bamford is a London watch brand founded by George Bamford, known for customising watches from other makers with colour, black coatings and bespoke details.
- keywords: bamford, bamford london, custom watches, george bamford
- status: written

Bamford is a London watch brand founded by George Bamford, known for customising watches from other makers with colour, black coatings and bespoke details. It now also makes its own collections under the name Bamford London.

## baume-mercier

- name: Baume & Mercier
- title: Baume & Mercier watches: history and key facts
- description: Baume & Mercier appears twice in the registry.
- keywords: baume & mercier, duplicate
- status: written

Baume & Mercier appears twice in the registry. Please see the entry for the main Baume et Mercier brand, founded in 1830, and merge the two once the registry is cleaned up.

## baume-et-mercier

- name: Baume et Mercier
- title: Baume et Mercier watches: history and key facts
- description: Baume & Mercier is a Swiss watchmaker founded in 1830 by Louis-Victor Baume and later joined by the Mercier family.
- keywords: baume & mercier, clifton, riviera, hampton
- status: written

Baume & Mercier is a Swiss watchmaker founded in 1830 by Louis-Victor Baume and later joined by the Mercier family. The brand is known for the Clifton, the Riviera and the Hampton. It was acquired by the Damiani Group in 2026.

## bell-ross

- name: Bell & Ross
- title: Bell & Ross watches: history and key facts
- description: Bell & Ross is a watch brand founded in 2005 by Bruno Belamich and Carlos Rosillo, with its design studio in Paris.
- keywords: bell & ross, br 01, aviation watch, square watch, paris
- status: written

Bell & Ross is a watch brand founded in 2005 by Bruno Belamich and Carlos Rosillo, with its design studio in Paris. It is best known for the BR 01, a square watch inspired by aircraft cockpit instruments, and for aviation and military-style collections.

## benrus

- name: Benrus
- title: Benrus watches: history and key facts
- description: Benrus is an American watch brand founded in New York in 1921.
- keywords: benrus, military watch, type i, vintage american watches
- status: written

Benrus is an American watch brand founded in New York in 1921. It supplied military watches, and its Type I and Type II models have a strong following among collectors of vintage field watches.

## berneron

- name: Berneron
- title: Berneron watches: history and key facts
- description: Berneron watch brand: key facts from the Tick Ticker registry.
- keywords: berneron, berneron watches
- status: stub

Berneron is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## bernhard-lederer

- name: Bernhard Lederer
- title: Bernhard Lederer watches: history and key facts
- description: Bernhard Lederer watch brand: key facts from the Tick Ticker registry.
- keywords: bernhard lederer, bernhard lederer watches
- status: stub

Bernhard Lederer is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## bianchet

- name: Bianchet
- title: Bianchet watches: history and key facts
- description: Bianchet watch brand: key facts from the Tick Ticker registry.
- keywords: bianchet, bianchet watches
- status: stub

Bianchet is a watch brand founded in 2017 and from Switzerland.

## billow-time-ltd

- name: Billow Time Watch Co.,Ltd
- title: Billow Time Watch Co.,Ltd watches: history and key facts
- description: Billow Time Watch Co.,Ltd watch brand: key facts from the Tick Ticker registry.
- keywords: billow time watch co.,ltd, billow time watch co.,ltd watches
- status: stub

Billow Time Watch Co.,Ltd is a watch brand founded in 2004 and based in Shenzhen, China.

## black-pearl-zircon

- name: Black Pearl Zircon SA
- title: Black Pearl Zircon SA watches: history and key facts
- description: Black Pearl Zircon SA watch brand: key facts from the Tick Ticker registry.
- keywords: black pearl zircon sa, black pearl zircon sa watches
- status: stub

Black Pearl Zircon SA is a watch brand founded in 1987 and based in Biel/Bienne, Switzerland.

## blancpain

- name: Blancpain
- title: Blancpain watches: history, Fifty Fathoms and Villeret
- description: Blancpain dates to 1735 in Villeret, created the Fifty Fathoms dive watch in 1953 and is now a Swatch Group manufacture in Le Brassus.
- keywords: blancpain, fifty fathoms, villeret, air command, ladybird, mechanical watches, le brassus, swatch group
- status: reviewed

### When was Blancpain founded?

Blancpain dates its origins to 1735, when Jehan-Jacques Blancpain is recorded as a watchmaker in Villeret, in the Bernese Jura. On that basis it presents itself as the oldest watch brand in the world. The business stayed in the Blancpain family for almost two hundred years, and in 1932 it passed to Betty Fiechter, one of the first women to run a Swiss watch company.

### What is the Blancpain Fifty Fathoms?

In 1953 Blancpain produced the Fifty Fathoms, among the first modern dive watches. It was developed with Captain Robert Maloubier and Lieutenant Claude Riffaud of the French Navy's combat divers, who needed a sturdy, legible watch with a rotating bezel to track time underwater. The Fifty Fathoms set rules that most dive watches still follow and was later used by navies and by Jacques-Yves Cousteau's team in the film The Silent World.

### Does Blancpain make quartz watches?

Like many brands, Blancpain was almost wiped out by quartz watches in the 1970s. In 1983 Jacques Piguet and Jean-Claude Biver bought the name and relaunched it in the Vallée de Joux with a slogan stating that Blancpain had never made a quartz watch and never would. Its range of complications, such as the moon phase and the full calendar, helped revive traditional mechanical watchmaking in the 1980s.

### Who owns Blancpain?

Blancpain has belonged to the Swatch Group since 1992 and makes its own movements in Le Brassus and Le Sentier. The Fifty Fathoms remains its main line, including the Bathyscaphe, and has been the basis of a widely noticed collaboration with Swatch, the Scuba Fifty Fathoms, since 2023. The Villeret collection carries the classical complications, the Air Command is a revived pilot's chronograph, and the Ladybird was among the smallest round ladies' movements when it first appeared in 1956.

The brand also supports ocean research and exploration through its Blancpain Ocean Commitment programme.

### Does Tick Ticker track Blancpain prices?

Blancpain is on the list of brands followed by Tick Ticker's list-price tracker, which launches in January 2027 with official prices in Switzerland, France, the United Kingdom and the United States. The Fifty Fathoms and Villeret references are the brand's core lines and the first to watch for price changes. Each tracked reference gets its own price page with the list price in each market, a regional comparison in Swiss francs and a dated history of price changes.

## bomberg

- name: Bomberg
- title: Bomberg watches: history and key facts
- description: Bomberg watch brand: key facts from the Tick Ticker registry.
- keywords: bomberg, bomberg watches
- status: stub

Bomberg is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## bovet-1822

- name: Bovet 1822
- title: Bovet 1822 watches: history and key facts
- description: Bovet 1822 is the same brand as Bovet Fleurier, founded in 1822 by Édouard Bovet.
- keywords: bovet 1822, duplicate
- status: written

Bovet 1822 is the same brand as Bovet Fleurier, founded in 1822 by Édouard Bovet. Please see that entry and merge the two once the registry is cleaned up.

## bovet-fleurier

- name: Bovet Fleurier
- title: Bovet Fleurier watches: history and key facts
- description: Bovet is a Swiss watchmaker founded in 1822 by Édouard Bovet and based in Fleurier.
- keywords: bovet, amadeo, fleurier watches, haute horlogerie
- status: written

Bovet is a Swiss watchmaker founded in 1822 by Édouard Bovet and based in Fleurier. It is famous for richly decorated watches, convertible cases such as the Amadeo and in-house movements. It has been owned by Pascal Raffy since 2001.

## breguet

- name: Breguet
- title: Breguet prices and history: Classique, Marine, Type XX
- description: Follow Breguet Swiss list prices for the Classique, Marine and Type XX, alongside the history of the house that invented the tourbillon.
- keywords: breguet prices, breguet list price, breguet, abraham-louis breguet, tourbillon, classique, marine, type xx, tradition, guilloché, marie-antoinette
- status: reviewed

### When was Breguet founded?

Breguet was founded in Paris in 1775 by Abraham-Louis Breguet, a watchmaker born in Neuchâtel in 1747. He opened his workshop on the Quai de l'Horloge, on the Île de la Cité, and became one of the most inventive watchmakers in history. His customers included Marie-Antoinette, Napoleon Bonaparte and much of the European aristocracy.

### What did Abraham-Louis Breguet invent?

His inventions are still used today. He perfected the self-winding perpétuelle watch, invented the overcoil balance spring and the pare-chute shock protection, and in 1801 patented the tourbillon, a rotating carriage that compensates for the effects of gravity on the balance. He also designed the slim Breguet hands with their open moons, numerals that carry his name, and engine-turned guilloché dials. In 1810 he made one of the first known wristwatches, for Caroline Murat, Queen of Naples.

The most famous Breguet is the Marie-Antoinette, a pocket watch with every complication known at the time, ordered in 1783 and only finished in 1827, after both the queen and Breguet had died. Stolen from a Jerusalem museum in 1983 and recovered in 2007, it inspired a replica made by the modern company.

### Who owns Breguet?

After the founder's death, the house passed through his family and then the English Brown family, before a series of owners in the twentieth century. In 1999 it was bought by the Swatch Group, which moved production to L'Abbaye in the Vallée de Joux and rebuilt its manufacture.

### What are Breguet's main collections?

The modern collection draws on the archives. Classique is the dress line with guilloché dials. Marine is the sporting line, Tradition shows its movement on the dial, and Type XX, a pilot's chronograph made for the French Air Force in the 1950s, was relaunched in 2023. Breguet celebrated its 250th anniversary in 2025 with a new Classique Souscription.

### How much does a Breguet watch cost?

From January 2027, Tick Ticker publishes the official Swiss list prices of 15 Breguet references, checked every day, with a dated history of every price change. The tracker covers 15 references across the Classique, Marine and Type XX lines. Each reference has its own price page, so you can follow what a new Classique or Type XX costs in Swiss francs and spot each increase as soon as the brand makes it.

## breitling

- name: Breitling
- title: Breitling prices and history: Navitimer, Chronomat
- description: Compare Breitling list prices for the Navitimer, Chronomat and Superocean in Switzerland, France, the UK and the US, with the brand's history.
- keywords: breitling prices, breitling list price, breitling, navitimer, chronomat, superocean, avenger, premier, top time, pilot chronograph, grenchen
- status: reviewed

### When was Breitling founded?

Breitling was founded in 1884 by Léon Breitling in Saint-Imier, where he made chronographs and precision counters for scientific and industrial use. The company moved to La Chaux-de-Fonds in 1892, and its history since has been closely tied to the chronograph.

### What is the Breitling Navitimer?

Léon's son Gaston introduced one of the first wrist chronographs with an independent pusher in 1915. His grandson Willy added a second pusher in 1934, separating the start and reset functions in the layout that most chronographs still use. The Chronomat of 1942 carried a circular slide rule for calculations, an idea developed further in the Navitimer of 1952. Adopted by the Aircraft Owners and Pilots Association, the Navitimer became one of the definitive pilot's watches and has stayed in production since.

In 1969 Breitling was part of the group, with Heuer and others, that launched Calibre 11, one of the first automatic chronograph movements. The quartz crisis forced the Breitling family to sell, and in 1979 the brand was bought by Ernest Schneider, who moved it to Grenchen and relaunched the Chronomat in 1984. Later highlights include the Emergency of 1995, with a built-in distress beacon, and the in-house calibre B01 chronograph of 2009.

### Who owns Breitling?

In 2017 the Schneider family sold Breitling to the investment firm CVC Capital Partners. Partners Group joined as a shareholder in 2021 and later became the controlling owner. The brand has since reorganised its collections around a few families: Navitimer for aviation, Chronomat and Avenger for sport, Superocean for diving, Top Time and Premier for vintage-inspired models.

In 2023 Breitling bought Universal Genève, a dormant Geneva brand known for its mid-century chronographs. 

### How much does a Breitling watch cost?

From January 2027, Tick Ticker publishes the official list prices of 20 Breitling references in Switzerland, France, the United Kingdom and the United States, checked every day. Each reference has its own price page with the current list price in each market, a regional comparison converted into Swiss francs and a dated history of every price change. Breitling sets its prices in Swiss francs and converts them by market, so the same chronograph can cost noticeably more in one country than another. It is the quickest way to see where a new Navitimer or Superocean costs least and how much Breitling has raised its prices over time.

## bremont

- name: Bremont
- title: Bremont watches: history and key facts
- description: Bremont is a British watchmaker founded in 2002 by the brothers Nick and Giles English and based in Henley-on-Thames.
- keywords: bremont, british watches, martin-baker, henley-on-thames, pilot watch
- status: written

Bremont is a British watchmaker founded in 2002 by the brothers Nick and Giles English and based in Henley-on-Thames. It makes rugged tool watches and has long been linked with the Martin-Baker ejection seat company and with aviation heritage.

## bulgari

- name: Bulgari
- title: Bulgari watches: history and key facts
- description: Bulgari is a Roman jeweller founded in 1884 by Sotirios Voulgaris and part of LVMH.
- keywords: bulgari watches, octo finissimo, serpenti, bulgari bulgari
- status: written

Bulgari is a Roman jeweller founded in 1884 by Sotirios Voulgaris and part of LVMH. Its watchmaking stands out for bold design and for ultra-thin records, with the Octo Finissimo, as well as the Serpenti jewellery watch and the Bulgari Bulgari. Watches are developed and assembled in Switzerland.

## bulova-company

- name: Bulova Watch Company
- title: Bulova Watch Company watches: history and key facts
- description: Bulova is an American watch company founded in New York in 1875 by Joseph Bulova.
- keywords: bulova, accutron, lunar pilot, american watch
- status: written

Bulova is an American watch company founded in New York in 1875 by Joseph Bulova. It introduced the Accutron tuning-fork watch in 1960 and supplied a chronograph that went to the Moon on Apollo 15. It is owned by Citizen.

## bebe-lune-studio

- name: Bébé Lune Studio
- title: Bébé Lune Studio watches: history and key facts
- description: Bébé Lune Studio watch brand: key facts from the Tick Ticker registry.
- keywords: bébé lune studio, bébé lune studio watches
- status: stub

Bébé Lune Studio is a watch brand from France.

## candino

- name: Candino
- title: Candino watches: history and key facts
- description: Candino is a Swiss watch brand founded in 1945 in Biel/Bienne and known for affordable Swiss watches in the classic style.
- keywords: candino, swiss watches, affordable swiss watch
- status: written

Candino is a Swiss watch brand founded in 1945 in Biel/Bienne and known for affordable Swiss watches in the classic style.

## canon-quartz

- name: Canon Quartz
- title: Canon Quartz watches: history and key facts
- description: Canon Quartz watch brand: key facts from the Tick Ticker registry.
- keywords: canon quartz, canon quartz watches
- status: stub

Canon Quartz is a watch brand founded in 1997 and based in Ahmedabad, India.

## carl-f-bucherer

- name: Carl F. Bucherer
- title: Carl F. Bucherer watches: history and key facts
- description: Carl F.
- keywords: carl f. bucherer, manero, patravi, lucerne watches
- status: written

Carl F. Bucherer is a Swiss watchmaker founded in Lucerne in 1888 by Carl Friedrich Bucherer. The brand is known for refined dress watches such as the Manero and for the Patravi range, and it develops its own movements, including the peripheral-rotor calibre.

## cartier

- name: Cartier
- title: Cartier prices and history: Tank, Santos, Ballon Bleu
- description: Compare Cartier list prices for the Tank, Santos and Ballon Bleu in Switzerland, France, the UK and the US, with history since 1847.
- keywords: cartier prices, cartier list price, cartier, cartier watches, tank, santos, ballon bleu, panthère, crash, richemont
- status: reviewed

### When was Cartier founded?

Cartier was founded in Paris in 1847, when Louis-François Cartier took over the jewellery workshop of his master. His grandsons Louis, Pierre and Jacques turned it into an international house, with branches in Paris, London and New York, and supplied jewels to most of the royal families of Europe.

### What are Cartier's most famous watches?

Watchmaking came through Louis Cartier. In 1904 he designed a wristwatch for his friend Alberto Santos-Dumont, a Brazilian aviator who needed to read the time without taking his hands off the controls. The square Santos, with its exposed screws on the bezel, is regarded as one of the first wristwatches designed for men. It went on general sale in 1911, made in partnership with Edmond Jaeger.

The Tank followed in 1917, said to be inspired by the outline of the tanks seen on the Western Front, and it went on sale in 1919. Its rectangular case with side brancards has been produced in dozens of versions, from the Tank Louis Cartier to the Tank Américaine and the Tank Française. Later shapes include the Baignoire, the Crash (1967), inspired by a melted watch, the Panthère (1983) and the Ballon Bleu (2007), with its crown protected by a sapphire cabochon.

### Where are Cartier watches made?

For most of the twentieth century Cartier's watches were made by specialist suppliers. In 2001 the house opened its own manufacture in La Chaux-de-Fonds, and since 2008 it has developed in-house movements, including skeleton and mysterious-hours calibres in its Fine Watchmaking collections.

### Who owns Cartier?

Cartier is the largest brand of the Richemont group, which was created around Cartier and the Rupert family's luxury holdings in 1988. Its watches sit between jewellery and horology, and some of its most valuable vintage pieces are the Cartier London models of the 1960s and 1970s.

### How much does a Cartier watch cost?

From January 2027, Tick Ticker publishes the official list prices of 20 Cartier references in Switzerland, France, the United Kingdom and the United States, checked every day. Each reference has its own price page with the current list price in each market, a regional comparison converted into Swiss francs and a dated history of every price change. Cartier sets a separate list price for each country, and the gap between markets can be large enough to matter on a gold watch. It is the quickest way to see where a new Santos or Tank costs least and how much Cartier has raised its prices over time.

## century

- name: Century
- title: Century watches: history and key facts
- description: Century watch brand: key facts from the Tick Ticker registry.
- keywords: century, century watches
- status: stub

Century is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## chanel

- name: Chanel
- title: Chanel watches: history and key facts
- description: Chanel is a Parisian fashion house founded in 1910 by Gabrielle Chanel, and it entered watchmaking in 1987 with the Première.
- keywords: chanel watches, j12, première, ceramic watch
- status: written

Chanel is a Parisian fashion house founded in 1910 by Gabrielle Chanel, and it entered watchmaking in 1987 with the Première. Its icon is the J12, launched in 2000 in black and later white high-tech ceramic.

## charriol

- name: Charriol
- title: Charriol watches: history and key facts
- description: Charriol is a Swiss luxury watch and jewellery brand founded in Geneva in 1983 by Philippe Charriol.
- keywords: charriol, saint-tropez, celtic, cable bracelet, geneva
- status: written

Charriol is a Swiss luxury watch and jewellery brand founded in Geneva in 1983 by Philippe Charriol. Its design signature is the twisted steel cable, which appears on the bezel and bracelet of the Saint-Tropez and Celtic collections.

## chaumet

- name: Chaumet
- title: Chaumet watches: history and key facts
- description: Chaumet is a Parisian jewellery house founded in 1780 by Marie-Étienne Nitot, jeweller to Napoleon, and is now based on the Place Vendôme.
- keywords: chaumet, place vendôme, jewellery watches, liens, joséphine
- status: written

Chaumet is a Parisian jewellery house founded in 1780 by Marie-Étienne Nitot, jeweller to Napoleon, and is now based on the Place Vendôme. It is a member of LVMH and also makes jewellery watches, including the Liens and the Joséphine ranges.

## chopard

- name: Chopard
- title: Chopard watches: history and key facts
- description: Chopard is a Swiss watch and jewellery maker founded in 1860 by Louis-Ulysse Chopard.
- keywords: chopard, l.u.c, alpine eagle, happy diamonds, mille miglia
- status: written

Chopard is a Swiss watch and jewellery maker founded in 1860 by Louis-Ulysse Chopard. It has been owned by the Scheufele family since 1963 and works from Geneva and Fleurier, where it builds its L.U.C movements. Well-known collections include Happy Diamonds, the Alpine Eagle and the Mille Miglia.

## christopher-ward

- name: Christopher Ward
- title: Christopher Ward watches: history and key facts
- description: Christopher Ward is a British watch brand founded in 2004 by Mike France, Chris Ward and Peter Ellis.
- keywords: christopher ward, c60 trident, the twelve, british watch brand
- status: written

Christopher Ward is a British watch brand founded in 2004 by Mike France, Chris Ward and Peter Ellis. It sells directly to the public online, which allows it to price Swiss-made mechanical watches such as the C60 Trident and The Twelve below the traditional retail model.

## chronotechna

- name: Chronotechna
- title: Chronotechna watches: history and key facts
- description: Chronotechna watch brand: key facts from the Tick Ticker registry.
- keywords: chronotechna, chronotechna watches
- status: stub

Chronotechna is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## citizen

- name: Citizen
- title: Citizen watches: history and key facts
- description: Citizen is a Japanese watch company founded in Tokyo in 1918 and one of the largest watchmakers in the world.
- keywords: citizen watches, eco-drive, japanese watches, citizen promaster
- status: written

Citizen is a Japanese watch company founded in Tokyo in 1918 and one of the largest watchmakers in the world. It is best known for Eco-Drive, a light-powered technology that removes the need for a battery change. Its group also includes brands such as Bulova and Frédérique Constant.

## code41

- name: Code41
- title: Code41 watches: history and key facts
- description: Code41 watch brand: key facts from the Tick Ticker registry.
- keywords: code41, code41 watches
- status: stub

Code41 is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## corum

- name: Corum
- title: Corum watches: history and key facts
- description: Corum is a Swiss watchmaker founded in La Chaux-de-Fonds in 1955 by René Bannwart and Gaston Ries.
- keywords: corum, golden bridge, admiral's cup, coin watch
- status: written

Corum is a Swiss watchmaker founded in La Chaux-de-Fonds in 1955 by René Bannwart and Gaston Ries. Its signature creations include the skeletonised Golden Bridge, the twelve-sided Admiral's Cup and the Coin watch set with a real gold coin as the dial.

## cuervo-y-sobrinos

- name: Cuervo y Sobrinos
- title: Cuervo y Sobrinos watches: history and key facts
- description: Cuervo y Sobrinos is a watch brand founded in Havana in 1882 and relaunched in Switzerland in the 1990s.
- keywords: cuervo y sobrinos, robusto, historiador, havana watches
- status: written

Cuervo y Sobrinos is a watch brand founded in Havana in 1882 and relaunched in Switzerland in the 1990s. Its watches take their inspiration from Cuban cigar culture, in models such as the Robusto, the Historiador and the Torpedo.

## cvstos

- name: Cvstos
- title: Cvstos watches: history and key facts
- description: Cvstos watch brand: key facts from the Tick Ticker registry.
- keywords: cvstos, cvstos watches
- status: stub

Cvstos is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## cyma

- name: Cyma Watches
- title: Cyma Watches watches: history and key facts
- description: Cyma is a Swiss watch brand founded in 1862 by Henri Frédéric Sandoz in Le Locle.
- keywords: cyma, navystar, le locle, vintage swiss watches
- status: written

Cyma is a Swiss watch brand founded in 1862 by Henri Frédéric Sandoz in Le Locle. It was known for the Navystar and for its chronometer certificates.

## cyrus

- name: Cyrus Genève
- title: Cyrus Genève watches: history and key facts
- description: Cyrus Genève watch brand: key facts from the Tick Ticker registry.
- keywords: cyrus genève, cyrus genève watches
- status: stub

Cyrus Genève is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## czapek

- name: Czapek Genève
- title: Czapek Genève watches: history and key facts
- description: Czapek Genève is a Swiss watch brand named after François Czapek, a Polish watchmaker who co-founded Patek Philippe's predecessor.
- keywords: czapek, antarctique, quai des bergues, geneva watches
- status: written

Czapek Genève is a Swiss watch brand named after François Czapek, a Polish watchmaker who co-founded Patek Philippe's predecessor. It was relaunched in 2015 and is known for the Antarctique, an integrated-bracelet sports watch, and the Quai des Bergues.

## damasko

- name: Damasko
- title: Damasko watches: history and key facts
- description: Damasko is a German watchmaker founded in 1994 by Konrad Damasko in Barbing, near Regensburg.
- keywords: damasko, german watches, ice-hardened steel, pilot watch
- status: written

Damasko is a German watchmaker founded in 1994 by Konrad Damasko in Barbing, near Regensburg. The brand is known for tool watches in its own ice-hardened steel, which resists scratches and magnetic fields, and for its pilot and diver models.

## daniel-wellington

- name: Daniel Wellington
- title: Daniel Wellington watches: history and key facts
- description: Daniel Wellington is a Swedish watch brand founded in 2011 by Filip Tysander in Uppsala.
- keywords: daniel wellington, minimalist watches, nato strap, swedish watch brand
- status: written

Daniel Wellington is a Swedish watch brand founded in 2011 by Filip Tysander in Uppsala. Its slim, minimalist quartz watches with interchangeable straps grew into a global business through influencer marketing.

## dao

- name: DAO Watches
- title: DAO Watches watches: history and key facts
- description: DAO Watches watch brand: key facts from the Tick Ticker registry.
- keywords: dao watches, dao watches watches
- status: stub

DAO Watches is a watch brand based in London, the United Kingdom.

## de-bethune

- name: De Bethune
- title: De Bethune watches: history and key facts
- description: De Bethune is a Swiss independent watchmaker founded in 2002 by David Zanetta and Denis Flageollet and based in L'Auberson.
- keywords: de bethune, db28, independent watchmaker, l'auberson
- status: written

De Bethune is a Swiss independent watchmaker founded in 2002 by David Zanetta and Denis Flageollet and based in L'Auberson. It is known for futuristic watches such as the DB28, with floating lugs and a triple pare-chute, and for the Dream Watch series.

## delma

- name: Delma
- title: Delma watches: history and key facts
- description: Delma is a Swiss watch brand founded in 1924 and based in Lengnau.
- keywords: delma watches, blue shark, dive watch, swiss watch
- status: written

Delma is a Swiss watch brand founded in 1924 and based in Lengnau. It is best known for robust dive watches such as the Blue Shark and the Shell Star, offered at accessible prices with Swiss mechanical movements.

## dueber-hampden-company

- name: Dueber-Hampden Watch Company
- title: Dueber-Hampden Watch Company watches: history and key facts
- description: Dueber-Hampden Watch Company watch brand: key facts from the Tick Ticker registry.
- keywords: dueber-hampden watch company, dueber-hampden watch company watches
- status: stub

Dueber-Hampden Watch Company is a watch brand from the United States.

## ebel

- name: Ebel
- title: Ebel watches: history and key facts
- description: Ebel is a Swiss watch brand founded in La Chaux-de-Fonds in 1911 by Eugène Blum and Alice Lévy, who created the name from their initials.
- keywords: ebel, architects of time, sport classic, ebel wave
- status: written

Ebel is a Swiss watch brand founded in La Chaux-de-Fonds in 1911 by Eugène Blum and Alice Lévy, who created the name from their initials. The house styled itself the Architects of Time and is remembered for the Sport Classic, the Wave and the 1911 collection.

## eberhard

- name: Eberhard & Co.
- title: Eberhard & Co. watches: history and key facts
- description: Eberhard & Co.
- keywords: eberhard & co, extra-fort, scafograf, tazio nuvolari, chronograph
- status: written

Eberhard & Co. is a Swiss watchmaker founded in 1887 by Georges-Lucien Eberhard in La Chaux-de-Fonds and now based in Biel/Bienne. It is a specialist in chronographs, with the Extra-Fort of 1919, the Scafograf diver and the Tazio Nuvolari collection among its landmarks.

## elka

- name: Elka Watch Co.
- title: Elka Watch Co. watches: history and key facts
- description: Elka Watch Co. watch brand: key facts from the Tick Ticker registry.
- keywords: elka watch co., elka watch co. watches
- status: stub

Elka Watch Co. is a watch brand founded in 2022 and based in Neuchâtel, Switzerland.

## entreprise-gugumus-freres

- name: Entreprise Gugumus frères
- title: Entreprise Gugumus frères watches: history and key facts
- description: Entreprise Gugumus frères watch brand: key facts from the Tick Ticker registry.
- keywords: entreprise gugumus frères, entreprise gugumus frères watches
- status: stub

Entreprise Gugumus frères is a watch brand based in Nancy, France.

## eta

- name: ETA SA
- title: ETA SA watches: history and key facts
- description: ETA SA is a Swiss movement maker founded in the nineteenth century and based in Grenchen.
- keywords: eta, eta 2824, eta 7750, swiss movements, grenchen
- status: written

ETA SA is a Swiss movement maker founded in the nineteenth century and based in Grenchen. Part of the Swatch Group, it supplies calibres such as the 2824 and 7750, which power watches from many brands.

## eterna

- name: Eterna
- title: Eterna watches: history and key facts
- description: Eterna is a Swiss watchmaker founded in Grenchen in 1856 by Josef Girard and Urs Schild.
- keywords: eterna, kon-tiki, eterna-matic, grenchen watches
- status: written

Eterna is a Swiss watchmaker founded in Grenchen in 1856 by Josef Girard and Urs Schild. It is credited with the ball-bearing rotor of the Eterna-Matic of 1948 and is the maker of the Kon-Tiki dive watch, still produced today.

## f-p-journe

- name: F.P.Journe
- title: F.P.Journe watches: history and key facts
- description: F.P.Journe is a Geneva watchmaker founded in 1999 by François-Paul Journe.
- keywords: f.p.journe, chronomètre à résonance, tourbillon souverain, independent watchmaker
- status: written

F.P.Journe is a Geneva watchmaker founded in 1999 by François-Paul Journe. The brand builds its own movements with gold and rhodium finishing, and is known for the Tourbillon Souverain, the Chronomètre à Résonance and the Chronomètre Bleu.

## farer

- name: Farer
- title: Farer watches: history and key facts
- description: Farer watch brand: key facts from the Tick Ticker registry.
- keywords: farer, farer watches
- status: stub

Farer is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## favre-bulle

- name: Favre-Bulle
- title: Favre-Bulle watches: history and key facts
- description: Favre-Bulle watch brand: key facts from the Tick Ticker registry.
- keywords: favre-bulle, favre-bulle watches
- status: stub

Favre-Bulle is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## favre-leuba

- name: Favre-Leuba
- title: Favre-Leuba watches: history and key facts
- description: Favre-Leuba is one of the oldest Swiss watch brands, traced to 1737 and Abraham Favre in Le Locle.
- keywords: favre-leuba, bivouac, raider, oldest swiss watch brands
- status: written

Favre-Leuba is one of the oldest Swiss watch brands, traced to 1737 and Abraham Favre in Le Locle. It produced the Bivouac in 1962, the first mechanical wristwatch with an altimeter and barometer, and later the Raider diving watches.

## femtoprint

- name: FEMTOPRINT
- title: FEMTOPRINT watches: history and key facts
- description: FEMTOPRINT watch brand: key facts from the Tick Ticker registry.
- keywords: femtoprint, femtoprint watches
- status: stub

FEMTOPRINT is a watch brand founded in 2013 and based in Agno, Switzerland.

## ferdinand-berthoud

- name: Ferdinand Berthoud
- title: Ferdinand Berthoud watches: history and key facts
- description: Ferdinand Berthoud is a Swiss haute horlogerie brand named after the eighteenth-century horologist famed for his marine chronometers.
- keywords: ferdinand berthoud, marine chronometer, fleurier, haute horlogerie
- status: written

Ferdinand Berthoud is a Swiss haute horlogerie brand named after the eighteenth-century horologist famed for his marine chronometers. It was relaunched in 2006 under Chopard and is based in Fleurier, where it makes chronometer watches.

## festina

- name: Festina
- title: Festina watches: history and key facts
- description: Festina is a watch brand founded in Barcelona in 1980 and the best-known name of the Festina Lotus group.
- keywords: festina, festina lotus, cycling watch, spanish watch brand
- status: written

Festina is a watch brand founded in Barcelona in 1980 and the best-known name of the Festina Lotus group. It sells sports and fashion watches and is known for its sponsorship of cycling.

## fiyta

- name: Fiyta
- title: Fiyta watches: history and key facts
- description: Fiyta is a Chinese watch brand founded in 1987 in Shenzhen.
- keywords: fiyta, chinese watches, astronaut watch, shenzhou
- status: written

Fiyta is a Chinese watch brand founded in 1987 in Shenzhen. It became widely known as the maker of the watches worn by Chinese astronauts on Shenzhou missions.

## fortis-uhren

- name: Fortis Uhren
- title: Fortis Uhren watches: history and key facts
- description: Fortis is a Swiss watch brand founded in 1912 by Walter Vogt and based in Grenchen.
- keywords: fortis, cosmonauts, flieger, marinemaster, grenchen
- status: written

Fortis is a Swiss watch brand founded in 1912 by Walter Vogt and based in Grenchen. It made its name with the Cosmonauts watches that have been used in space, and its collections include the Flieger and the Marinemaster.

## franchi-menotti

- name: Franchi Menotti
- title: Franchi Menotti watches: history and key facts
- description: Franchi Menotti watch brand: key facts from the Tick Ticker registry.
- keywords: franchi menotti, franchi menotti watches
- status: stub

Franchi Menotti is a watch brand founded in 1974 and from Italy.

## frederique-constant

- name: Frédérique Constant
- title: Frédérique Constant watches: history and key facts
- description: Frédérique Constant is a Swiss watchmaker founded in Geneva in 1988 by Peter and Aletta Stas.
- keywords: frédérique constant, slimline, swiss watches, accessible luxury
- status: written

Frédérique Constant is a Swiss watchmaker founded in Geneva in 1988 by Peter and Aletta Stas. It built its name on accessible luxury, with in-house movements, a strong Slimline range and the Manufacture collection. It now belongs to the Citizen group.

## seal

- name: Geneva seal
- title: Geneva seal watches: history and key facts
- description: The Geneva Seal, or Poinçon de Genève, is a quality hallmark created in 1886 for watches made and finished in the canton of Geneva.
- keywords: geneva seal, poinçon de genève, watch hallmark, geneva watches
- status: written

The Geneva Seal, or Poinçon de Genève, is a quality hallmark created in 1886 for watches made and finished in the canton of Geneva. It is a certification, not a brand, and is carried by makers such as Patek Philippe and Vacheron Constantin.

## girard-perregaux

- name: Girard-Perregaux
- title: Girard-Perregaux watches: history and key facts
- description: Girard-Perregaux is a Swiss manufacture with a history dating to 1791, known for the Three Gold Bridges Tourbillon and the Laureato.
- keywords: girard-perregaux, laureato, tourbillon, three gold bridges
- status: written

Girard-Perregaux is a Swiss manufacture that traces its history to 1791 and the work of Jean-François Bautte, and takes its name from Constant Girard and Marie Perregaux. It is known for the Tourbillon with Three Gold Bridges and for the Laureato, a steel sports watch first launched in 1975.

## glashutte-original

- name: Glashütte Original
- title: Glashütte Original watches: history and key facts
- description: Glashütte Original is a German watchmaker from Saxony, established in 1994 and known for the PanoMaticLunar, the Senator and the Seventies.
- keywords: glashütte original, senator, panomaticlunar, german watches
- status: written

Glashütte Original is a German watchmaker based in the Saxon town of Glashütte and established in 1994 as the successor to the region's historic production. A Swatch Group brand, it is known for the PanoMaticLunar, the Senator and the Seventies.

## glycine

- name: Glycine Watch SA
- title: Glycine Watch SA watches: history and key facts
- description: Glycine is a Swiss watch brand founded in 1914 by Eugène Meylan and based in Biel/Bienne.
- keywords: glycine, airman, combat sub, swiss pilot watch
- status: written

Glycine is a Swiss watch brand founded in 1914 by Eugène Meylan and based in Biel/Bienne. It is known for the Airman, introduced in 1953 as a 24-hour pilot watch, and for the Combat Sub diver.

## grand-seiko

- name: Grand Seiko
- title: Grand Seiko prices and history: Spring Drive, Snowflake
- description: Compare Grand Seiko list prices for 111 references in Switzerland, France, the UK and the US, plus the history of Spring Drive and Zaratsu.
- keywords: grand seiko prices, grand seiko list price, grand seiko, spring drive, zaratsu, hi-beat, evolution 9, snowflake, shizukuishi, japanese luxury watches
- status: reviewed

### When was Grand Seiko founded?

Grand Seiko was created by Seiko in 1960 to build a Japanese watch that could match the best Swiss models for accuracy and finish. The first Grand Seiko, made by Seiko's Suwa Seikosha factory, was the first watch in Japan made to a chronometer standard. Seiko then set its own, stricter Grand Seiko standard for timekeeping in 1966.

The 1960s brought the design and technical foundations. The 44GS of 1967 set out the Grand Seiko Style, a design language of flat, mirror-polished surfaces, sharp edges and large, faceted hands and markers. The brand produced its first hi-beat automatic movement, running at 36,000 vibrations an hour, in 1968. Production stopped in the 1970s as Seiko focused on quartz, and the line returned in 1988, first with high-precision quartz movements.

### What is Grand Seiko Spring Drive?

Grand Seiko's most distinctive invention is Spring Drive. Developed by Seiko over more than twenty years and first used in a Seiko watch in 1999, it combines a mainspring with an electronic regulator, so the seconds hand sweeps continuously rather than ticking. Spring Drive Grand Seiko models followed in 2004.

### Where are Grand Seiko watches made?

The brand is known for finishing that uses Zaratsu, a blade polishing technique that gives distortion-free mirror surfaces, and for dials inspired by Japanese nature and the seasons. The best known is the Snowflake, its textured white dial evoking the snow around Shinshu. Watches are made in two workshops: the Shinshu Watch Studio for Spring Drive and quartz, and the Grand Seiko Studio Shizukuishi in Iwate for mechanical movements.

### Is Grand Seiko separate from Seiko?

In 2017 Grand Seiko became a brand in its own right, with the Seiko name removed from its dials. Since then it has expanded abroad with boutiques and the Evolution 9 design and movement line. It offers comparable finishing to Swiss watches at lower prices, which is a large part of its appeal.

### How much does a Grand Seiko watch cost?

From January 2027, Tick Ticker publishes the official list prices of 111 Grand Seiko references in Switzerland, France, the United Kingdom and the United States, checked every day. Each reference has its own price page with the current list price in each market, a regional comparison converted into Swiss francs and a dated history of every price change. With more than a hundred references followed, Grand Seiko is the most completely covered brand on the tracker. It is the quickest way to see where a new Snowflake or Evolution 9 costs least and how much Grand Seiko has raised its prices over time.

## grovana

- name: Grovana Watch
- title: Grovana Watch watches: history and key facts
- description: Grovana Watch watch brand: key facts from the Tick Ticker registry.
- keywords: grovana watch, grovana watch watches
- status: stub

Grovana Watch is a watch brand founded in 1924 and based in Tenniken, Switzerland.

## h-moser

- name: H. Moser & Cie.
- title: H. Moser & Cie. watches: history and key facts
- description: H.
- keywords: h. moser & cie, endeavour, streamliner, fumé dial
- status: written

H. Moser & Cie. is a Swiss watchmaker named after Heinrich Moser, who founded a watch house in Schaffhausen in 1828. Relaunched in 2005, it is known for fumé dials, minimalist styling and models such as the Endeavour and the Streamliner.

## hamilton

- name: Hamilton
- title: Hamilton watches: history and key facts
- description: Hamilton is a watch brand founded in 1892 in Lancaster, Pennsylvania, and now part of the Swatch Group with headquarters in Biel/Bienne.
- keywords: hamilton watches, khaki field, ventura, american watch heritage
- status: written

Hamilton is a watch brand founded in 1892 in Lancaster, Pennsylvania, and now part of the Swatch Group with headquarters in Biel/Bienne. It combines American heritage with Swiss production and is well known for the Khaki Field, the Ventura and a long record of watches in film.

## harris-horology

- name: Harris Horology
- title: Harris Horology watches: history and key facts
- description: Harris Horology watch brand: key facts from the Tick Ticker registry.
- keywords: harris horology, harris horology watches
- status: stub

Harris Horology is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## harry-winston

- name: Harry Winston
- title: Harry Winston watches: history and key facts
- description: Harry Winston is a New York jeweller founded in 1932 and nicknamed the King of Diamonds.
- keywords: harry winston, opus, high jewellery watches, diamond watches
- status: written

Harry Winston is a New York jeweller founded in 1932 and nicknamed the King of Diamonds. The house makes high jewellery and haute horlogerie watches, including the Opus series made with independent watchmakers. Its watch business belongs to the Swatch Group.

## havu-oy

- name: Havu Watches Oy
- title: Havu Watches Oy watches: history and key facts
- description: Havu Watches Oy watch brand: key facts from the Tick Ticker registry.
- keywords: havu watches oy, havu watches oy watches
- status: stub

Havu Watches Oy is a watch brand founded in 2019 and based in Oulu, Finland.

## hyderabad-allwyn-limited

- name: Hyderabad Allwyn Limited
- title: Hyderabad Allwyn Limited watches: history and key facts
- description: Hyderabad Allwyn Limited watch brand: key facts from the Tick Ticker registry.
- keywords: hyderabad allwyn limited, hyderabad allwyn limited watches
- status: stub

Hyderabad Allwyn Limited is a watch brand founded in 1942 and based in Hyderabad, India.

## invicta-group

- name: Invicta Watch Group
- title: Invicta Watch Group watches: history and key facts
- description: Invicta is a watch brand based in Hollywood, Florida, that traces its name to a Swiss firm established in 1837.
- keywords: invicta, invicta pro diver, florida watches
- status: written

Invicta is a watch brand based in Hollywood, Florida, that traces its name to a Swiss firm established in 1837. It sells a large range of divers and chronographs at modest prices.

## iwc-schaffhausen

- name: IWC Schaffhausen
- title: IWC Schaffhausen watches: history and key collections
- description: IWC Schaffhausen was founded in 1868 by the American Florentine Ariosto Jones and is known for its Pilot's Watches, the Portugieser and the Ingenieur.
- keywords: iwc, iwc schaffhausen, portugieser, pilot's watch, big pilot, ingenieur, portofino, pellaton, schaffhausen
- status: reviewed

### When was IWC founded?

IWC, the International Watch Company, was founded in 1868 by Florentine Ariosto Jones, an American watchmaker from Boston. Jones wanted to combine Swiss craftsmanship with American production methods, and he chose Schaffhausen, in German-speaking Switzerland, because the Rhine could power his machines through a hydroelectric dam. That makes IWC the only major Swiss brand based in the north-east of the country.

### What are IWC's best-known watches?

The business struggled at first and passed in 1880 to the Rauschenbach family, who ran it for more than a century. Their son-in-law, the psychologist Carl Gustav Jung, was among the shareholders. In 1936 IWC introduced its first Special Pilot's Watch. The Mark XI of 1948, built for the British Royal Air Force, became a reference for military pilot's watches.

The Portugieser began in 1939, when two Portuguese merchants asked for a large wristwatch with the precision of a marine chronometer. IWC fitted a pocket-watch movement into a large steel case, and the line returned in 1993 as one of the brand's most important collections. The Ingenieur, launched in 1955 with soft-iron protection against magnetism, was redesigned by Gérald Genta in 1976. The Big Pilot of 2002 and the Portofino dress range complete the catalogue.

### What makes IWC watches distinctive?

IWC is known for its engineering approach. The Pellaton automatic winding system, devised by technical director Albert Pellaton in the 1950s, is still used in its in-house calibres, and the brand has worked extensively with titanium, ceramic and its own coloured ceramic materials. In 2018 it opened a new manufacture centre in Schaffhausen.

### Who owns IWC?

IWC has been part of the Richemont group since 2000, when it was bought with Jaeger-LeCoultre and A. Lange & Söhne. Its Pilot's Watches remain the best-selling line and the usual entry point to the brand.

### Does Tick Ticker track IWC prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. IWC's Pilot's Watches and Portugieser are among the most compared models in their price range.

## jaeger-lecoultre

- name: Jaeger-LeCoultre
- title: Jaeger-LeCoultre prices and history: Reverso, Master
- description: Follow Jaeger-LeCoultre Swiss list prices for 66 references, including the Reverso and Master Ultra Thin, plus the brand's history.
- keywords: jaeger lecoultre prices, jaeger lecoultre list price, jaeger-lecoultre, reverso, atmos, master ultra thin, master control, polaris, calibre 101, vallée de joux
- status: reviewed

### When was Jaeger-LeCoultre founded?

Jaeger-LeCoultre began in 1833, when Antoine LeCoultre opened a small workshop in Le Sentier, in the Vallée de Joux. He invented a machine for cutting watch pinions and in 1844 the millionometre, the first instrument able to measure to a thousandth of a millimetre. In 1847 the company introduced a keyless winding system that removed the need for a separate key.

In 1866 the LeCoultre workshop became one of the first in the valley to bring all the crafts of watchmaking under one roof, hence the name La Grande Maison. For decades it supplied movements to other houses, including Patek Philippe, Audemars Piguet and Vacheron Constantin. The partnership with the Paris-based watchmaker Edmond Jaeger, which began in 1903, led to the joint name Jaeger-LeCoultre in 1937.

### How many calibres has Jaeger-LeCoultre made?

The house has created more than 1,200 calibres. Calibre 101 of 1929 is still one of the smallest mechanical movements ever made, used in jewellery watches such as the one worn by Queen Elizabeth II at her coronation. The Atmos clock, produced from 1936, runs almost indefinitely on small changes in air temperature.

### What is the Jaeger-LeCoultre Reverso?

The Reverso is the brand's signature. Launched in 1931 for British officers playing polo in India, its rectangular case swivels to protect the glass, and the flat metal back has been used for engravings and enamel ever since. Later lines include the Master Control of 1992, the Master Ultra Thin, the Polaris dive and sports range, revived in 2018, and the Duomètre and Gyrotourbillon complications.

### Who owns Jaeger-LeCoultre?

Jaeger-LeCoultre has belonged to Richemont since 2000. It remains a full manufacture, with around 180 crafts practised in Le Sentier, and its prices sit just below the top tier of Geneva houses while offering similar levels of finishing.

### How much does a Jaeger-LeCoultre watch cost?

From January 2027, Tick Ticker publishes the official Swiss list prices of 66 Jaeger-LeCoultre references, checked every day, with a dated history of every price change. With 66 references followed, from the Reverso to the Polaris, the tracker covers most of the current catalogue. Each reference has its own price page, so you can follow what a new Reverso or Master Ultra Thin costs in Swiss francs and spot each increase as soon as the brand makes it.

## jaguar

- name: Jaguar Watches
- title: Jaguar Watches watches: history and key facts
- description: Jaguar Watches watch brand: key facts from the Tick Ticker registry.
- keywords: jaguar watches, jaguar watches watches
- status: stub

Jaguar Watches is a watch brand founded in 1938 and based in Barcelona, Spain.

## jaquet-droz

- name: Jaquet Droz
- title: Jaquet Droz watches: history and key facts
- description: Jaquet Droz is a Swiss watch brand that goes back to Pierre Jaquet-Droz, the eighteenth-century watchmaker who built remarkable automata.
- keywords: jaquet droz, grande seconde, automata, la chaux-de-fonds
- status: written

Jaquet Droz is a Swiss watch brand that goes back to Pierre Jaquet-Droz, the eighteenth-century watchmaker who built remarkable automata. Its collections include the Grande Seconde and works in miniature art, and it is part of the Swatch Group.

## jaz

- name: Jaz
- title: Jaz watches: history and key facts
- description: Jaz watch brand: key facts from the Tick Ticker registry.
- keywords: jaz, jaz watches
- status: stub

Jaz is a watch brand founded in 1919 and based in Paris, France.

## js-reykjavik

- name: JS Watch Reykjavík
- title: JS Watch Reykjavík watches: history and key facts
- description: JS Watch Reykjavík watch brand: key facts from the Tick Ticker registry.
- keywords: js watch reykjavík, js watch reykjavík watches
- status: stub

JS Watch Reykjavík is a watch brand based in Reykjavík, Iceland.

## junghans

- name: Junghans
- title: Junghans watches: history and key facts
- description: Junghans is a German watch brand founded in 1861 by Erhard Junghans in Schramberg.
- keywords: junghans, max bill, meister, radio-controlled watch, german watches
- status: written

Junghans is a German watch brand founded in 1861 by Erhard Junghans in Schramberg. It is known for Bauhaus-inspired design, most famously the Max Bill collection of 1956, and for the first radio-controlled wristwatch in 1990.

## kallinich-claeys

- name: Kallinich Claeys
- title: Kallinich Claeys watches: history and key facts
- description: Kallinich Claeys watch brand: key facts from the Tick Ticker registry.
- keywords: kallinich claeys, kallinich claeys watches
- status: stub

Kallinich Claeys is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kauri

- name: Kauri Watches
- title: Kauri Watches watches: history and key facts
- description: Kauri Watches watch brand: key facts from the Tick Ticker registry.
- keywords: kauri watches, kauri watches watches
- status: stub

Kauri Watches is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kees-engelbarts

- name: Kees Engelbarts
- title: Kees Engelbarts watches: history and key facts
- description: Kees Engelbarts watch brand: key facts from the Tick Ticker registry.
- keywords: kees engelbarts, kees engelbarts watches
- status: stub

Kees Engelbarts is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kerbedanz

- name: Kerbedanz
- title: Kerbedanz watches: history and key facts
- description: Kerbedanz watch brand: key facts from the Tick Ticker registry.
- keywords: kerbedanz, kerbedanz watches
- status: stub

Kerbedanz is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kikuchi-nakagawa

- name: Kikuchi Nakagawa
- title: Kikuchi Nakagawa watches: history and key facts
- description: Kikuchi Nakagawa watch brand: key facts from the Tick Ticker registry.
- keywords: kikuchi nakagawa, kikuchi nakagawa watches
- status: stub

Kikuchi Nakagawa is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kollokium

- name: kollokium
- title: kollokium watches: history and key facts
- description: kollokium watch brand: key facts from the Tick Ticker registry.
- keywords: kollokium, kollokium watches
- status: stub

kollokium is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## konstantin-chaykin

- name: Konstantin Chaykin
- title: Konstantin Chaykin watches: history and key facts
- description: Konstantin Chaykin is a Moscow independent watchmaker known for complicated and humorous watches such as the Joker and the Cinema.
- keywords: konstantin chaykin, joker, cinema, russian watchmaker, independent watch
- status: written

Konstantin Chaykin is a Moscow watchmaker who runs an independent studio, creating complicated and humorous watches such as the Joker and the Cinema, which uses a moving-eye dial and a screen-like display.

## kross

- name: Kross Manufacture
- title: Kross Manufacture watches: history and key facts
- description: Kross Manufacture watch brand: key facts from the Tick Ticker registry.
- keywords: kross manufacture, kross manufacture watches
- status: stub

Kross Manufacture is a watch brand founded in 2020 and based in Gland, Switzerland.

## kross-studio

- name: Kross Studio
- title: Kross Studio watches: history and key facts
- description: Kross Studio watch brand: key facts from the Tick Ticker registry.
- keywords: kross studio, kross studio watches
- status: stub

Kross Studio is a watch brand founded in 2020 and based in Gland, Switzerland.

## kudoke

- name: Kudoke
- title: Kudoke watches: history and key facts
- description: Kudoke watch brand: key facts from the Tick Ticker registry.
- keywords: kudoke, kudoke watches
- status: stub

Kudoke is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## kurono-tokyo

- name: Kurono Tokyo
- title: Kurono Tokyo watches: history and key facts
- description: Kurono Tokyo watch brand: key facts from the Tick Ticker registry.
- keywords: kurono tokyo, kurono tokyo watches
- status: stub

Kurono Tokyo is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## l-epee-1839

- name: L'Epée 1839
- title: L'Epée 1839 watches: history and key facts
- description: L'Epée 1839 watch brand: key facts from the Tick Ticker registry.
- keywords: l'epée 1839, l'epée 1839 watches
- status: stub

L'Epée 1839 is a watch brand founded in 1839 and based in Delémont, Switzerland.

## l-leroy

- name: L.Leroy
- title: L.Leroy watches: history and key facts
- description: L.Leroy is a French horological house with roots in eighteenth-century Paris and the Le Roy family of clockmakers.
- keywords: l. leroy, leroy watches, french watchmaking, paris
- status: written

L.Leroy is a French horological house with roots in eighteenth-century Paris and the Le Roy family of clockmakers. It is remembered for ambitious complicated watches, and the name has been revived for modern collections.

## lang-heyne

- name: Lang & Heyne
- title: Lang & Heyne watches: history and key facts
- description: Lang & Heyne is a German watch brand based in Dresden, Saxony.
- keywords: lang & heyne, dresden watches, saxon watchmaking, german watches
- status: written

Lang & Heyne is a German watch brand based in Dresden, Saxony. It makes small series of hand-finished watches in the Saxon tradition and names its models after Saxon figures and places.

## laurent-ferrier

- name: Laurent Ferrier
- title: Laurent Ferrier watches: history and key facts
- description: Laurent Ferrier is a Geneva watchmaker founded in 2009 by Laurent Ferrier, a former Patek Philippe technical director.
- keywords: laurent ferrier, galet micro-rotor, classic origin, independent watchmaker
- status: written

Laurent Ferrier is a Geneva watchmaker founded in 2009 by Laurent Ferrier, a former Patek Philippe technical director. Its understated watches, such as the Galet Micro-Rotor and the Classic Origin, combine hand finishing with thin automatic movements.

## laventure

- name: Laventure
- title: Laventure watches: history and key facts
- description: Laventure watch brand: key facts from the Tick Ticker registry.
- keywords: laventure, laventure watches
- status: stub

Laventure is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lebois

- name: Lebois & Co
- title: Lebois & Co watches: history and key facts
- description: Lebois & Co watch brand: key facts from the Tick Ticker registry.
- keywords: lebois & co, lebois & co watches
- status: stub

Lebois & Co is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lemania

- name: Lemania
- title: Lemania watches: history and key facts
- description: Lemania is a Swiss movement maker with a long chronograph tradition, and part of the Swatch Group.
- keywords: lemania, chronograph movement, calibre 2310, swatch group
- status: written

Lemania is a Swiss movement maker with a long chronograph tradition, and part of the Swatch Group. Its calibre 2310 formed the base of the Omega Speedmaster calibre 321.

## les-reveils-bayard

- name: Les réveils Bayard
- title: Les réveils Bayard watches: history and key facts
- description: Les réveils Bayard watch brand: key facts from the Tick Ticker registry.
- keywords: les réveils bayard, les réveils bayard watches
- status: stub

Les réveils Bayard is a watch brand founded in 1867 and based in Saint-Nicolas-d'Aliermont, France.

## ligure

- name: Ligure Watches
- title: Ligure Watches watches: history and key facts
- description: Ligure Watches watch brand: key facts from the Tick Ticker registry.
- keywords: ligure watches, ligure watches watches
- status: stub

Ligure Watches is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## linde-werdelin

- name: Linde Werdelin
- title: Linde Werdelin watches: history and key facts
- description: Linde Werdelin is a watch brand founded in 2002 by the Danish designers Jorn Werdelin and Morten Linde.
- keywords: linde werdelin, oktopus, biformeter, modular watch, danish design
- status: written

Linde Werdelin is a watch brand founded in 2002 by the Danish designers Jorn Werdelin and Morten Linde. It is known for a modular concept in which a watch can be paired with a detachable instrument, as in the Oktopus diver and the Biformeter.

## liv-swiss

- name: LIV Swiss Watches
- title: LIV Swiss Watches watches: history and key facts
- description: LIV Swiss Watches watch brand: key facts from the Tick Ticker registry.
- keywords: liv swiss watches, liv swiss watches watches
- status: stub

LIV Swiss Watches is a watch brand founded in 2014 and based in Florida, the United States.

## longines

- name: Longines
- title: Longines prices and history: Spirit, Conquest, Legend
- description: Compare Longines list prices for the Spirit, Conquest and HydroConquest in Switzerland, France, the UK and the US, with history since 1832.
- keywords: longines prices, longines list price, longines, spirit, conquest, hydroconquest, master collection, legend diver, winged hourglass, saint-imier
- status: reviewed

### When was Longines founded?

Longines traces its history to 1832, when Auguste Agassiz joined a watch trading business in Saint-Imier, in the Bernese Jura. His nephew Ernest Francillon took over and in 1867 built a factory on a piece of land known as Les Longines, the long meadows, to bring all production together under one roof. The name stuck.

### What does the Longines logo mean?

The winged hourglass logo was registered in 1889 and is one of the oldest trademarks still in use in its original form, according to the World Intellectual Property Organization. Longines made its first chronograph calibre in 1878 and became known for precision. Its observatory chronometers won many trials in the early twentieth century.

### What is Longines known for?

Timing and aviation built the brand's reputation. Longines timed the first modern Olympic events in Athens in 1896 and has long been involved in show jumping, horse racing, tennis and alpine skiing. In aviation, it timed record flights and in 1931 developed the Hour Angle watch with Charles Lindbergh, an instrument for calculating longitude. Amelia Earhart also wore Longines.

### Who owns Longines?

Like most Swiss brands, Longines suffered in the quartz crisis. It became part of SMH, now the Swatch Group, in 1983, and it sits in the group's upper middle range, between Tissot and Omega. Its strategy has been to offer classic design and good value, which has made it one of the best-selling Swiss brands by volume, particularly in China.

### What are Longines' main collections?

The current collection mixes heritage and sport. The Master Collection and La Grande Classique cover dress watches. The Spirit line, launched in 2020, honours the aviation pioneers. The Conquest and HydroConquest cover sport and diving, and the Legend Diver revives a model from the 1960s. Many models now carry COSC chronometer certification and silicon balance springs, both of which add to its value proposition.

### How much does a Longines watch cost?

From January 2027, Tick Ticker publishes the official list prices of 20 Longines references in Switzerland, France, the United Kingdom and the United States, checked every day. Each reference has its own price page with the current list price in each market, a regional comparison converted into Swiss francs and a dated history of every price change. Longines is one of the most popular first Swiss watches, so small differences between countries add up for buyers comparing options. It is the quickest way to see where a new Spirit or HydroConquest costs least and how much Longines has raised its prices over time.

## lorca

- name: Lorca
- title: Lorca watches: history and key facts
- description: Lorca watch brand: key facts from the Tick Ticker registry.
- keywords: lorca, lorca watches
- status: stub

Lorca is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lorige

- name: Lorige
- title: Lorige watches: history and key facts
- description: Lorige watch brand: key facts from the Tick Ticker registry.
- keywords: lorige, lorige watches
- status: stub

Lorige is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lornet

- name: Lornet
- title: Lornet watches: history and key facts
- description: Lornet watch brand: key facts from the Tick Ticker registry.
- keywords: lornet, lornet watches
- status: stub

Lornet is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## louis-erard

- name: Louis Erard
- title: Louis Erard watches: history and key facts
- description: Louis Erard is a Swiss watch brand founded in 1929 and based in Le Noirmont.
- keywords: louis erard, excellence, le noirmont, independent watchmakers
- status: written

Louis Erard is a Swiss watch brand founded in 1929 and based in Le Noirmont. It is known for its Excellence collection and for creative collaborations with independent watchmakers and designers, which bring serious horology to a more accessible price.

## louis-moinet

- name: Louis Moinet
- title: Louis Moinet watches: history and key facts
- description: Louis Moinet is a Swiss watch brand named after the French inventor of the chronograph principle, who built the compteur de tierces in 1816.
- keywords: louis moinet, compteur de tierces, meteorite watch, chronograph inventor
- status: written

Louis Moinet is a Swiss watch brand named after the French inventor of the chronograph principle, who built the compteur de tierces in 1816. The brand was revived in 2004 and creates limited editions, often including meteorite and other unusual materials.

## louis-vuitton

- name: Louis Vuitton
- title: Louis Vuitton watches: history and key facts
- description: Louis Vuitton is a French luxury house founded in 1854 and part of LVMH.
- keywords: louis vuitton watches, tambour, escale, la fabrique du temps
- status: written

Louis Vuitton is a French luxury house founded in 1854 and part of LVMH. In watchmaking it is known for the Tambour, launched in 2002, and the Escale, and its workshop La Fabrique du Temps produces complicated pieces.

## lucky-harvey

- name: Lucky Harvey
- title: Lucky Harvey watches: history and key facts
- description: Lucky Harvey watch brand: key facts from the Tick Ticker registry.
- keywords: lucky harvey, lucky harvey watches
- status: stub

Lucky Harvey is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## ludovic-ballouard

- name: Ludovic Ballouard Genève
- title: Ludovic Ballouard Genève watches: history and key facts
- description: Ludovic Ballouard Genève is a Geneva independent watchmaker, creator of the Half Time and the Upside Down.
- keywords: ludovic ballouard, half time, upside down, independent watchmaker, geneva
- status: written

Ludovic Ballouard Genève is an independent watchmaker based in Geneva and the creator of the Half Time and the Upside Down, watches that show the time in an unusual way. The brand produces only a handful of pieces a year.

## lundis-bleus

- name: Lundis Bleus
- title: Lundis Bleus watches: history and key facts
- description: Lundis Bleus watch brand: key facts from the Tick Ticker registry.
- keywords: lundis bleus, lundis bleus watches
- status: stub

Lundis Bleus is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lyor

- name: Lyor
- title: Lyor watches: history and key facts
- description: Lyor watch brand: key facts from the Tick Ticker registry.
- keywords: lyor, lyor watches
- status: stub

Lyor is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## lyrique

- name: Lyrique
- title: Lyrique watches: history and key facts
- description: Lyrique watch brand: key facts from the Tick Ticker registry.
- keywords: lyrique, lyrique watches
- status: stub

Lyrique is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## magana

- name: Magana
- title: Magana watches: history and key facts
- description: Magana watch brand: key facts from the Tick Ticker registry.
- keywords: magana, magana watches
- status: stub

Magana is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## modules-technologies

- name: Manufacture Modules Technologies
- title: Manufacture Modules Technologies: history and key facts
- description: Manufacture Modules Technologies watch brand: key facts from the Tick Ticker registry.
- keywords: manufacture modules technologies, manufacture modules technologies watches
- status: stub

Manufacture Modules Technologies is a watch brand founded in 2015 and based in Geneva, Switzerland.

## royale-d-horlogerie-de-paris

- name: Manufacture royale d'horlogerie de Paris
- title: Manufacture royale d'horlogerie de Paris
- description: Manufacture royale d'horlogerie de Paris watch brand: key facts from the Tick Ticker registry.
- keywords: manufacture royale d'horlogerie de paris, manufacture royale d'horlogerie de paris watches
- status: stub

Manufacture royale d'horlogerie de Paris is a watch brand based in Paris, France.

## marco-tedeschi

- name: Marco Tedeschi
- title: Marco Tedeschi watches: history and key facts
- description: Marco Tedeschi watch brand: key facts from the Tick Ticker registry.
- keywords: marco tedeschi, marco tedeschi watches
- status: stub

Marco Tedeschi is a watch brand founded in 2020 and based in Gland, Switzerland.

## marea

- name: Marea
- title: Marea watches: history and key facts
- description: Marea watch brand: key facts from the Tick Ticker registry.
- keywords: marea, marea watches
- status: stub

Marea is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## maurice-lacroix

- name: Maurice Lacroix
- title: Maurice Lacroix watches: history and key facts
- description: Maurice Lacroix is a Swiss watch brand founded in 1975 and based in Zurich.
- keywords: maurice lacroix, aikon, pontos, masterpiece
- status: written

Maurice Lacroix is a Swiss watch brand founded in 1975 and based in Zurich. It is known for the Aikon and Pontos ranges and for the Masterpiece collection, with a focus on design and value. The brand belongs to the DKSH group.

## meistersinger

- name: MeisterSinger
- title: MeisterSinger watches: history and key facts
- description: MeisterSinger is a German watch brand founded in 2001 in Münster.
- keywords: meistersinger, single-hand watch, german watches, münster
- status: written

MeisterSinger is a German watch brand founded in 2001 in Münster. It specialises in single-hand watches that show the time on one hand, an idea that dates back to early clocks, and its collections include the Neo, the Pangaea and the Circularis.

## mido

- name: Mido
- title: Mido watches: history and key facts
- description: Mido is a Swiss watch brand founded in 1918 by Georges Schaeren and now based in Le Locle.
- keywords: mido, multifort, ocean star, baroncelli
- status: written

Mido is a Swiss watch brand founded in 1918 by Georges Schaeren and now based in Le Locle. Part of the Swatch Group, it is known for the Multifort, the Ocean Star and the Baroncelli, and for good-value automatic watches.

## millclock

- name: Millclock
- title: Millclock watches: history and key facts
- description: Millclock watch brand: key facts from the Tick Ticker registry.
- keywords: millclock, millclock watches
- status: stub

Millclock is a watch brand from Ukraine.

## milus

- name: Milus
- title: Milus watches: history and key facts
- description: Milus is a Swiss watch brand founded in 1919 in Biel/Bienne by Georges Schlup.
- keywords: milus, herculis, tirion, biel watches
- status: written

Milus is a Swiss watch brand founded in 1919 in Biel/Bienne by Georges Schlup. It is known for the Herculis and Tirion collections and for the Snow Star, a watch with a distinctive star-shaped second hand and patterned dial.

## mpm-quality

- name: MPM-Quality
- title: MPM-Quality watches: history and key facts
- description: MPM-Quality watch brand: key facts from the Tick Ticker registry.
- keywords: mpm-quality, mpm-quality watches
- status: stub

MPM-Quality is a watch brand founded in 1994 and based in Frýdek-Místek, the Czech Republic.

## nappey

- name: Nappey
- title: Nappey watches: history and key facts
- description: Nappey watch brand: key facts from the Tick Ticker registry.
- keywords: nappey, nappey watches
- status: stub

Nappey is a watch brand based in Besançon, France.

## omega

- name: Omega
- title: Omega watches: history, Speedmaster and Seamaster
- description: Omega, founded by Louis Brandt in 1848 and based in Biel/Bienne, makes the Speedmaster Moonwatch and the Seamaster and times the Olympic Games.
- keywords: omega watches, speedmaster moonwatch, seamaster, constellation, co-axial, master chronometer, biel
- status: reviewed

### When was Omega founded?

Omega traces its origins to 1848, when Louis Brandt began assembling pocket watches from parts supplied by local craftsmen in La Chaux-de-Fonds. His sons Louis-Paul and César moved the business to Biel/Bienne in 1880 and adopted industrial production. Their 1894 calibre, named Omega, proved so successful that it gave the company its name in 1903.

### What are Omega's best-known watches?

The brand's best-known watch is the Speedmaster. Launched in 1957 as a racing chronograph, it was tested and qualified by NASA in 1965 for crewed space flights, and Buzz Aldrin wore one on the Moon in July 1969. The Speedmaster Professional, known as the Moonwatch, has remained in the catalogue ever since with only gradual changes.

The Seamaster line dates from 1948 and covers everything from dress watches to professional dive models such as the Planet Ocean and the Ploprof. The Constellation, introduced in 1952, is the brand's chronometer-led dress range, recognisable by the observatory emblem on its caseback.

### What is the Omega Co-Axial escapement?

Omega has also driven technical change. In 1999 it became the first company to industrialise the Co-Axial escapement invented by the English watchmaker George Daniels, which reduces friction and the need for lubrication. Since 2015 most of its movements are certified Master Chronometer by METAS, the Swiss federal metrology institute, a test that includes resistance to magnetic fields of 15,000 gauss.

### Is Omega the Olympic timekeeper?

Sport keeps the name in view. Omega has been an official timekeeper of the Olympic Games since 1932, including the Milano Cortina Winter Games in 2026, and it is closely linked with the James Bond films.

### Who owns Omega?

Omega is the largest brand by sales in the Swatch Group, which brings together Breguet, Blancpain, Longines and Tissot among others. Its Swiss list prices are set centrally and adjusted for each market.

### Does Tick Ticker track Omega prices?

Omega is on the list of brands followed by Tick Ticker's list-price tracker, which launches in January 2027 with official prices in Switzerland, France, the United Kingdom and the United States. Omega sets its list prices centrally in Biel/Bienne and adjusts them for each market, so the Speedmaster Moonwatch and the Seamaster Diver 300M rarely cost the same in every country. Each tracked reference gets its own price page with the list price in each market, a regional comparison in Swiss francs and a dated history of price changes.

## orient-company

- name: Orient Watch Company
- title: Orient Watch Company watches: history and key facts
- description: Orient is a Japanese watchmaker founded in 1950 and part of the Seiko Epson group.
- keywords: orient watch, bambino, orient star, japanese automatic
- status: written

Orient is a Japanese watchmaker founded in 1950 and part of the Seiko Epson group. It is known for affordable automatic watches with in-house movements, including the Bambino and Orient Star ranges.

## oris

- name: Oris
- title: Oris watches: history and key facts
- description: Oris is an independent Swiss watchmaker founded in 1904 in Hölstein by Paul Cattin and Georges Christian.
- keywords: oris, aquis, big crown, divers sixty-five, calibre 400
- status: written

Oris is an independent Swiss watchmaker founded in 1904 in Hölstein by Paul Cattin and Georges Christian. It makes mechanical watches in the Aquis, Big Crown and Divers Sixty-Five ranges, and has its own Calibre 400 with a five-day power reserve.

## palazzo-gems

- name: Palazzo Watches & Gems
- title: Palazzo Watches & Gems watches: history and key facts
- description: Palazzo Watches & Gems watch brand: key facts from the Tick Ticker registry.
- keywords: palazzo watches & gems, palazzo watches & gems watches
- status: stub

Palazzo Watches & Gems is a watch brand founded in 2024 and based in Jersey City, the United States.

## panerai

- name: Panerai
- title: Panerai watches: history, Luminor and Radiomir
- description: Panerai began in Florence in 1860 and supplied the Italian Navy with diving instruments, which led to the Radiomir and the Luminor.
- keywords: panerai, luminor, radiomir, submersible, luminor due, italian navy, florence, neuchâtel
- status: reviewed

### When was Panerai founded?

Panerai was founded in Florence in 1860, when Giovanni Panerai opened a watch shop and workshop on the Ponte alle Grazie. The shop later moved to the Piazza San Giovanni, where it still trades, and the business became a supplier of precision instruments to the Regia Marina, the Italian Royal Navy.

### What are the Panerai Radiomir and Luminor?

In 1916 Guido Panerai, Giovanni's grandson, patented Radiomir, a radium-based paste that made dials and instruments luminous underwater. In 1936 the firm produced the first prototype Radiomir watches for the navy's frogmen, with large cushion-shaped cases, wire lugs and sandwich dials designed for legibility in murky water. The movements came from Rolex, which supplied Panerai for several decades.

The Luminor followed in the late 1940s, named after a safer tritium-based luminous material. Its most recognisable feature, the lever-operated bridge that locks and protects the crown, was patented in 1956. Panerai watches were classified as military equipment for many years and were largely unknown outside Italy until the 1990s.

### Who owns Panerai?

In 1993 the brand presented its first civilian collection, and in 1997 it was bought by the Vendôme group, now Richemont. Its rediscovery owed much to collectors and to Sylvester Stallone, who wore and gave away Panerai watches. The modern brand is based in Neuchâtel, where it opened its manufacture in 2002 and started making its own movements in 2005.

### What are Panerai's main collections?

Today's main lines are the Luminor, the Luminor Due, the Radiomir and the Submersible dive range. Panerai has also built a reputation for case materials, from bronze that develops a patina to recycled steel and its own composite and ceramic alloys. Its enthusiasts, the Paneristi, form one of the most active collector communities in watchmaking, and limited editions are often released with them in mind.

### Does Tick Ticker track Panerai prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Panerai's list prices vary widely with case material, from steel Luminor models to bronze and composite limited editions.

## parmigiani-fleurier

- name: Parmigiani Fleurier
- title: Parmigiani Fleurier watches: history and key facts
- description: Parmigiani Fleurier is a Swiss haute horlogerie brand based in Fleurier and built around the restoration expertise of Michel Parmigiani.
- keywords: parmigiani fleurier, tonda pf, toric, michel parmigiani
- status: written

Parmigiani Fleurier is a Swiss haute horlogerie brand based in Fleurier and built around the restoration expertise of Michel Parmigiani. Its collections include the Tonda PF and the Toric, and its movements are made in the vertically integrated Fleurier manufacture.

## patek-philippe

- name: Patek Philippe
- title: Patek Philippe watches: history, Nautilus and Calatrava
- description: Patek Philippe is a family-owned Geneva manufacture founded in 1839, known for the Calatrava, the Nautilus and its grand complications.
- keywords: patek philippe, nautilus, calatrava, aquanaut, grand complications, patek philippe seal, stern family, geneva
- status: reviewed

### When was Patek Philippe founded?

Patek Philippe dates its history to 1839, when the Polish emigrant Antoni Patek set up a watchmaking business in Geneva with his compatriot Franciszek Czapek. In 1845 Patek was joined by the French watchmaker Adrien Philippe, inventor of a keyless winding system that let a watch be wound and set through the crown. The firm took the name Patek Philippe & Co. in 1851.

The company built its reputation on precision and complications. It is credited with one of the first Swiss wristwatches, begun in 1868 for a Hungarian countess, and some of the most complicated watches of the twentieth century. The Henry Graves Supercomplication, finished in 1933 for an American banker, held the record as the most complicated watch for more than fifty years.

### Who owns Patek Philippe, and what are its key models?

Since 1932 Patek Philippe has been owned by the Stern family, who bought it during the Depression. That year also saw the launch of the Calatrava, reference 96, still the model of the classic round dress watch. In 1976 the company introduced the Nautilus, a steel sports watch designed by Gérald Genta with a porthole-shaped case, which became one of the most sought-after watches in the world. The Aquanaut followed in 1997, and the Cubitus, a square sports watch, in 2024.

### What is the Patek Philippe Seal?

All Patek Philippe watches carry the Patek Philippe Seal, the company's own quality standard since 2009, which covers the whole watch rather than the movement alone. Production takes place mainly at Plan-les-Ouates near Geneva, and the Patek Philippe Museum in Geneva holds one of the finest collections of watches anywhere.

### Why are Patek Philippe watches hard to buy?

The brand makes a limited number of watches each year and rarely discontinues references publicly, so waiting lists and secondary-market prices often sit well above list prices. Its advertising line, about never really owning a Patek Philippe but looking after it for the next generation, sums up the way the company presents itself.

### Does Tick Ticker track Patek Philippe prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Patek Philippe raises its list prices regularly, and for steel sports models such as the Nautilus and the Aquanaut, prices on the secondary market have often been far above list.

## piaget

- name: Piaget
- title: Piaget watches: history and key facts
- description: Piaget is a Swiss luxury house founded in 1874 by Georges Piaget in La Côte-aux-Fées and now based in Geneva.
- keywords: piaget, altiplano, ultra-thin watch, piaget polo
- status: written

Piaget is a Swiss luxury house founded in 1874 by Georges Piaget in La Côte-aux-Fées and now based in Geneva. It is a pioneer of ultra-thin movements, with the Altiplano, and also makes the Polo and jewellery watches. Piaget belongs to Richemont.

## rado

- name: Rado
- title: Rado watches: history and key facts
- description: Rado is a Swiss watchmaker based in Lengnau that took its name in 1957 and part of the Swatch Group.
- keywords: rado, diastar, ceramic watches, captain cook
- status: written

Rado is a Swiss watchmaker based in Lengnau that took its name in 1957 and part of the Swatch Group. It is known as a master of materials, notably high-tech ceramic, and for the DiaStar of 1962, one of the first scratch-resistant watches.

## raymond-weil

- name: Raymond Weil
- title: Raymond Weil watches: history and key facts
- description: Raymond Weil is an independent Swiss watch brand founded in Geneva in 1976 by Raymond Weil.
- keywords: raymond weil, freelancer, toccata, maestro, geneva watches
- status: written

Raymond Weil is an independent Swiss watch brand founded in Geneva in 1976 by Raymond Weil. Its best-known collections include the Freelancer, Toccata and Maestro, and the brand has long been linked with music.

## ressence

- name: Ressence
- title: Ressence watches: history and key facts
- description: Ressence is a Belgian watch brand founded by Benoît Mintiens in Antwerp.
- keywords: ressence, type 1, type 3, orbital convex system, belgian watches
- status: written

Ressence is a Belgian watch brand founded by Benoît Mintiens in Antwerp. Its watches have no crown and use rotating discs in place of hands, with an orbital system that makes the dial look like a single flat surface, as in the Type 1 and Type 3.

## rexhep-rexhepi

- name: Rexhep Rexhepi
- title: Rexhep Rexhepi watches: history and key facts
- description: Rexhep Rexhepi is a Geneva watchmaker, born in Kosovo and the founder of Akrivia.
- keywords: rexhep rexhepi, akrivia, chronomètre contemporain, independent watchmaker
- status: written

Rexhep Rexhepi is a Geneva watchmaker, born in Kosovo and the founder of Akrivia. His creations, such as the Chronomètre Contemporain, mix classical hand finishing with a modern approach to design.

## richard-mille

- name: Richard Mille
- title: Richard Mille watches: history, materials and key models
- description: Richard Mille, launched in 2001 from Les Breuleux, makes ultra-light tonneau watches in carbon, titanium and ceramic, worn by top athletes.
- keywords: richard mille, rm 001, rm 011, rm 027, tonneau watch, ntpt carbon, rafael nadal, les breuleux
- status: reviewed

### Who founded Richard Mille?

Richard Mille is the brand of the French businessman of the same name, who spent most of his career in watch and jewellery management before deciding to create the watch he wanted to wear. In 1999 he began the project with his friend Dominique Guenat, whose family owned the watch company Montres Valgine in Les Breuleux, in the Jura. The first watch, the RM 001 tourbillon, was presented in 2001.

### Why are Richard Mille watches so light?

The brand applied the logic of motor racing and aerospace engineering to watchmaking. Its watches use tonneau-shaped, curved cases, skeletonised movements built on baseplates of titanium or carbon, and materials such as Carbon TPT, ceramic composites and sapphire. The aim is to make complicated watches light and shock-resistant enough to wear during sport.

That idea was tested in 2010 with the RM 027 for Rafael Nadal. It weighed less than 20 grams and was worn in matches, including on the clay at Roland-Garros. The brand has since worked with athletes from many sports, including the sprinter Yohan Blake, the golfer Bubba Watson and the Formula 1 driver Charles Leclerc, and it has partnered with the Ferrari Formula 1 team since 2021.

### What are Richard Mille's best-known models?

Richard Mille's models are numbered rather than named. The RM 011 flyback chronograph, the RM 035 for Nadal, the RM 07 ladies' watches and the ultra-thin RM UP-01, made with Ferrari, are among its best known. Production runs at a few thousand watches a year across several companies in the Jura, including Horométrie and the case maker ProArt. Audemars Piguet owns a minority stake.

### How much does a Richard Mille cost?

Prices usually run to six figures, and auction results often exceed them. Because the brand makes so few watches and adds new references often, a single model's list price can vary from year to year more than at most of its rivals.

### Does Tick Ticker track Richard Mille prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Richard Mille does not usually publish its prices, which makes list-price comparisons harder than for most brands.

## roger-dubuis

- name: Roger Dubuis
- title: Roger Dubuis watches: history and key facts
- description: Roger Dubuis is a Geneva watchmaker founded in 1995 by Roger Dubuis and Carlos Dias.
- keywords: roger dubuis, excalibur, geneva seal, skeleton watch
- status: written

Roger Dubuis is a Geneva watchmaker founded in 1995 by Roger Dubuis and Carlos Dias. It is known for the Excalibur and for bold skeleton and complicated watches that carry the Geneva Seal. The brand is part of Richemont.

## rolex

- name: Rolex
- title: Rolex prices and history: Submariner, Daytona, Datejust
- description: Follow Rolex list prices in Switzerland and every price change, alongside the history of the Oyster, the Submariner and the Daytona.
- keywords: rolex prices, rolex list price, rolex, oyster perpetual, submariner, datejust, daytona, gmt-master ii, day-date, hans wilsdorf
- status: reviewed

### When was Rolex founded?

Rolex began in London in 1905, when Hans Wilsdorf and his brother-in-law Alfred Davis set up a business importing Swiss movements and casing them for sale in Britain. Wilsdorf registered the Rolex name in 1908, and the company moved to Geneva in 1919, partly to escape heavy British duties on imported goods.

### What did Rolex invent?

Two inventions shaped the modern wristwatch. The Oyster case of 1926 was one of the first truly waterproof cases, and Wilsdorf proved it in 1927 when Mercedes Gleitze wore one while swimming the English Channel. In 1931 Rolex introduced the Perpetual, a self-winding mechanism with a rotor free to turn through 360 degrees. Almost every automatic watch made today follows the same principle.

### What are Rolex's best-known models?

The catalogue grew from those foundations. The Datejust of 1945 was the first self-winding chronometer wristwatch to show the date in a window on the dial. The Submariner and the Explorer followed in 1953, the GMT-Master in 1955, the Day-Date in 1956 and the Cosmograph Daytona in 1963. Each is still in the collection, updated in small steps rather than redesigned, which is one reason older references hold their value so well.

### Where are Rolex watches made?

Rolex makes its own movements, cases, bracelets and even its gold alloys, across sites in Geneva and Biel/Bienne. Since 2015 its watches carry the Superlative Chronometer certification, an in-house test that goes beyond the official COSC chronometer standard.

### Who owns Rolex?

The company has no shareholders to answer to. It is owned by the Hans Wilsdorf Foundation, which Wilsdorf set up in 1945 and which inherited the company when he died in 1960. In 2023 Rolex announced the purchase of Bucherer, one of its largest retailers, a move that took it directly into watch retail for the first time.

### How much does a Rolex watch cost?

Rolex list prices are set by market and usually revised at the start of each year, which makes them a useful benchmark for the whole Swiss industry.

From January 2027, Tick Ticker publishes the official Swiss list prices of 4 Rolex references, checked every day, with a dated history of every price change. Each reference has its own price page, so you can follow what a new Rolex costs in Swiss francs and spot each increase as soon as the brand makes it.

## ronda

- name: Ronda
- title: Ronda watches: history and key facts
- description: Ronda is a Swiss maker of quartz movements founded in 1946 and based in Lausen.
- keywords: ronda, quartz movements, swiss movements, lausen
- status: written

Ronda is a Swiss maker of quartz movements founded in 1946 and based in Lausen. Its movements power watches from many Swiss brands.

## rotary

- name: Rotary Watches
- title: Rotary Watches watches: history and key facts
- description: Rotary is a British watch brand founded in 1895 and based in London.
- keywords: rotary watches, british watch brand, london
- status: written

Rotary is a British watch brand founded in 1895 and based in London. It sells traditional dress and sports watches at accessible prices.

## sartory-billard

- name: Sartory Billard
- title: Sartory Billard watches: history and key facts
- description: Sartory Billard watch brand: key facts from the Tick Ticker registry.
- keywords: sartory billard, sartory billard watches
- status: stub

Sartory Billard is a watch brand founded in 2015 and from France.

## sea2see

- name: Sea2see
- title: Sea2see watches: history and key facts
- description: Sea2see watch brand: key facts from the Tick Ticker registry.
- keywords: sea2see, sea2see watches
- status: stub

Sea2see is a watch brand founded in 2015 and based in Barcelona, Spain.

## skmei

- name: Skmei
- title: Skmei watches: history and key facts
- description: Skmei is a Chinese watch brand founded in 2009 in Zhaoqing.
- keywords: skmei, chinese watches, sports watch, budget watch
- status: written

Skmei is a Chinese watch brand founded in 2009 in Zhaoqing. It sells digital and quartz sports watches at very low prices, mainly through online marketplaces.

## slava

- name: Slava watches
- title: Slava watches watches: history and key facts
- description: Slava is a Russian watch brand founded in Moscow in 1924 and linked to the Second Moscow Watch Factory.
- keywords: slava, soviet watches, moscow, vintage russian watches
- status: written

Slava is a Russian watch brand founded in Moscow in 1924 and linked to the Second Moscow Watch Factory. It is collected for its Soviet-era mechanical watches.

## solvil-et-titus

- name: Solvil et Titus
- title: Solvil et Titus watches: history and key facts
- description: Solvil et Titus watch brand: key facts from the Tick Ticker registry.
- keywords: solvil et titus, solvil et titus watches
- status: stub

Solvil et Titus is a watch brand founded in 1892 and based in Geneva, Switzerland.

## soren

- name: Soren Watches
- title: Soren Watches watches: history and key facts
- description: Soren Watches watch brand: key facts from the Tick Ticker registry.
- keywords: soren watches, soren watches watches
- status: stub

Soren Watches is a watch brand founded in 2025.

## soyuz

- name: SOYUZ
- title: SOYUZ watches: history and key facts
- description: SOYUZ watch brand: key facts from the Tick Ticker registry.
- keywords: soyuz, soyuz watches
- status: stub

SOYUZ is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## sylvi

- name: Sylvi
- title: Sylvi watches: history and key facts
- description: Sylvi watch brand: key facts from the Tick Ticker registry.
- keywords: sylvi, sylvi watches
- status: stub

Sylvi is a watch brand founded in 2015 and based in Surat, India.

## tag-heuer

- name: TAG Heuer
- title: TAG Heuer watches: history, Carrera and Monaco
- description: TAG Heuer, founded by Edouard Heuer in Saint-Imier in 1860, is known for chronographs such as the Carrera and Monaco and for motor-racing timing.
- keywords: tag heuer, heuer, carrera, monaco, autavia, aquaracer, formula 1, chronograph, lvmh
- status: reviewed

### When was TAG Heuer founded?

TAG Heuer began in 1860, when Edouard Heuer opened a watchmaking workshop in Saint-Imier, in the Bernese Jura. The firm soon moved to Biel/Bienne and specialised in timing. In 1887 Heuer patented the oscillating pinion, a part still used in many mechanical chronographs, and in 1916 it produced the Mikrograph, the first stopwatch accurate to one hundredth of a second.

### What are TAG Heuer's best-known watches?

Motor sport defined the brand in the 1960s. Jack Heuer, great-grandson of the founder, launched the Carrera in 1963, named after the Carrera Panamericana road race in Mexico, with a clean dial designed for legibility. The Autavia followed, and in 1969 Heuer, Breitling and partners introduced Calibre 11, one of the first automatic chronograph movements. It powered the square, water-resistant Monaco, which Steve McQueen wore in the film Le Mans in 1971.

### Why is it called TAG Heuer?

The quartz crisis hit the company hard. In 1985 it was bought by the investment group Techniques d'Avant Garde, and the name became TAG Heuer. The 1980s and 1990s brought sports models such as the Formula 1, the 2000 series and the Aquaracer diver, along with successful advertising with racing drivers and athletes.

### Who owns TAG Heuer?

TAG Heuer has belonged to LVMH since 1999 and is based in La Chaux-de-Fonds. It produces its own Heuer 02 chronograph movement and has developed the Connected smartwatch alongside its mechanical range. In 2025 TAG Heuer returned as official timekeeper of Formula 1 under a long-term agreement between LVMH and the championship, taking the role back from Rolex.

The brand's core lines today are the Carrera, the Monaco, the Aquaracer, the Formula 1 and the Link. Its prices sit at the accessible end of Swiss luxury, below Omega and Breitling for most steel models, which makes it a common first luxury watch.

### Does Tick Ticker track TAG Heuer prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. TAG Heuer's Carrera and Aquaracer sit at the accessible end of Swiss luxury, where differences in list price between countries matter most to buyers.

## the-school-of-watchmaking

- name: The Geneva School of Watchmaking
- title: The Geneva School of Watchmaking: history and key facts
- description: The Geneva School of Watchmaking dates to 1824, when the Société des arts de Genève began training watchmakers.
- keywords: geneva school of watchmaking, watchmaker training, geneva
- status: written

The Geneva School of Watchmaking dates to 1824, when the Société des arts de Genève began training watchmakers. It is an education institution rather than a watch brand.

## the-swatch-group

- name: The Swatch Group
- title: The Swatch Group watches: history and key facts
- description: The Swatch Group is the Swiss watch group in Biel/Bienne that owns Omega, Longines, Tissot, Breguet and Swatch, as well as the movement maker ETA.
- keywords: swatch group, omega, breguet, longines, tissot, eta
- status: written

The Swatch Group is the Swiss watch group based in Biel/Bienne and led by Nicolas Hayek after the 1983 merger of SSIH and ASUAG, a company with roots in 1931. It owns brands including Omega, Longines, Tissot, Breguet and Swatch, and the movement maker ETA.

## time-investments-limited

- name: Time Watch Investments Limited
- title: Time Watch Investments Limited: history and key facts
- description: Time Watch Investments Limited watch brand: key facts from the Tick Ticker registry.
- keywords: time watch investments limited, time watch investments limited watches
- status: stub

Time Watch Investments Limited is a watch brand from China.

## tissot

- name: Tissot
- title: Tissot prices and history: PRX, Seastar, Gentleman
- description: Compare Tissot list prices for the PRX, Seastar and Gentleman in Switzerland, France, the UK and the US, with the brand's history since 1853.
- keywords: tissot prices, tissot list price, tissot, prx, seastar, t-touch, gentleman, powermatic 80, le locle, swatch group, sports timekeeping
- status: reviewed

### When was Tissot founded?

Tissot was founded in Le Locle in 1853 by Charles-Félicien Tissot and his son Charles-Émile. The firm began by assembling pocket watches and soon found an unusual market: Charles-Émile travelled to Russia, where he sold Tissot watches for decades. That early export business made Tissot one of the first international Swiss watch brands.

The company was an early innovator. It made one of the first mass-produced pocket watches with two time zones in 1853, produced an early anti-magnetic wristwatch in 1930, and launched the Navigator, among the first automatic world-time watches, in 1953. In 1930 it merged with Omega to form SSIH, the group that later became part of SMH, now the Swatch Group, in 1983.

### Who owns Tissot?

In the Swatch Group, Tissot is the main entry-level Swiss mechanical brand and one of the largest Swiss brands by volume. It has a record of trying new materials. The Rock Watch of 1985 was cut from Alpine granite, followed by models in wood, mother-of-pearl and plastic. The T-Touch of 1999 was one of the first tactile-screen watches, with a compass, altimeter and barometer.

### What is the Tissot PRX?

Today's best seller is the PRX, a relaunch in 2021 of a 1978 model with an integrated bracelet. Its integrated design gave many buyers an affordable way into the style made popular by more expensive sports watches. Other key lines include the Seastar dive range, the Gentleman, the Le Locle and the Chemin des Tourelles. Many models use the Powermatic 80 automatic movement, with an 80-hour power reserve, made by the group's movement maker ETA.

### Is Tissot a sports timekeeper?

Tissot is a major sports timekeeper, working with the NBA, the Tour de France, MotoGP and international cycling, fencing and ice hockey. Its list prices make it a common first Swiss watch.

### How much does a Tissot watch cost?

From January 2027, Tick Ticker publishes the official list prices of 19 Tissot references in Switzerland, France, the United Kingdom and the United States, checked every day. Each reference has its own price page with the current list price in each market, a regional comparison converted into Swiss francs and a dated history of every price change. Tissot is often the first Swiss watch people buy, which makes its entry-level list prices a useful benchmark for the whole market. It is the quickest way to see where a new PRX or Seastar costs least and how much Tissot has raised its prices over time.

## traser

- name: Traser
- title: Traser watches: history and key facts
- description: Traser watch brand: key facts from the Tick Ticker registry.
- keywords: traser, traser watches
- status: stub

Traser is a watch brand from Switzerland.

## tudor

- name: Tudor
- title: Tudor watches: history, Black Bay and Pelagos
- description: Tudor, created by Rolex founder Hans Wilsdorf in 1926, is known for the Black Bay, the Pelagos and in-house movements since 2015.
- keywords: tudor, tudor watches, black bay, black bay 58, pelagos, ranger, royal, hans wilsdorf, kenissi
- status: reviewed

### Who founded Tudor?

Tudor was created by Hans Wilsdorf, the founder of Rolex. In 1926 the name The Tudor was registered on his behalf by the Geneva watch firm Veuve de Philippe Hüther. Wilsdorf took over the trademark in 1936 and set up Montres Tudor SA in 1946. His idea was a watch with Rolex's reliability, sold at a lower price, made possible by using movements bought from outside suppliers in Rolex-made cases.

The Tudor Oyster, launched in 1946 with a waterproof Rolex Oyster case, set the pattern. The Oyster Prince of 1952 added self-winding, and Tudor proved its toughness with expeditions such as the British North Greenland Expedition of 1952 to 1954. In 1954 the brand introduced its first dive watch, the Oyster Prince Submariner, and its divers were later supplied to navies, including the French Marine Nationale and the United States Navy.

### What is the Tudor Black Bay?

For years Tudor was seen as the cheaper sibling of Rolex. That changed in 2012 with the Black Bay, a diver that drew on vintage Tudor Submariners, with its snowflake hands and domed crystal. Variants such as the Black Bay 58 of 2018, the GMT and the Chrono turned it into the brand's main line. The Pelagos, a titanium professional diver, followed, along with the Ranger and the Royal.

### Does Tudor make its own movements?

In 2015 Tudor introduced its first in-house movement, the MT5621, and it now uses its own calibres across most of the range. They are made by Kenissi, a movement maker set up by Tudor that also supplies other brands, including Chanel and Breitling. Many of its movements are now certified Master Chronometer by METAS.

### Who owns Tudor?

Tudor remains part of the Rolex organisation, owned by the Hans Wilsdorf Foundation, and the name passed its centenary in 2026. Its prices are usually a fraction of those of comparable Rolex models.

### Does Tick Ticker track Tudor prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Tudor's list prices are a useful comparison with Rolex, since the two brands share an owner and often a design vocabulary.

## ulysse-nardin

- name: Ulysse Nardin
- title: Ulysse Nardin watches: history and key facts
- description: Ulysse Nardin is a Swiss watchmaker founded in Le Locle in 1846 by Ulysse Nardin.
- keywords: ulysse nardin, marine chronometer, freak, le locle
- status: written

Ulysse Nardin is a Swiss watchmaker founded in Le Locle in 1846 by Ulysse Nardin. It earned its reputation with marine chronometers and, from 2001, with the Freak, a watch with no hands or crown. It makes its own silicon components.

## union-horlogere

- name: Union Horlogère SA
- title: Union Horlogère SA watches: history and key facts
- description: Union Horlogère SA watch brand: key facts from the Tick Ticker registry.
- keywords: union horlogère sa, union horlogère sa watches
- status: stub

Union Horlogère SA is a watch brand founded in 1883 and based in Biel/Bienne, Switzerland.

## urwerk

- name: Urwerk
- title: Urwerk watches: history and key facts
- description: Urwerk is a Geneva watchmaker founded in 1997 by Felix Baumgartner and Martin Frei.
- keywords: urwerk, ur-103, satellite hours, independent watchmaker
- status: written

Urwerk is a Geneva watchmaker founded in 1997 by Felix Baumgartner and Martin Frei. Its watches tell the time with revolving satellite hours, and the UR-103 and the UR-111 show how unconventional design and precise movements can meet.

## vacheron-constantin

- name: Vacheron Constantin
- title: Vacheron Constantin watches: history and key models
- description: Vacheron Constantin, founded in Geneva in 1755, is the oldest watch manufacture in continuous operation. It makes the Overseas and the Patrimony.
- keywords: vacheron constantin, overseas, patrimony, traditionnelle, historiques, les cabinotiers, berkley grand complication, geneva
- status: reviewed

### When was Vacheron Constantin founded?

Vacheron Constantin was founded in Geneva in 1755, when the 24-year-old master watchmaker Jean-Marc Vacheron took on his first apprentice. The house has never stopped production since, and it describes itself as the oldest watch manufacture in continuous operation. Its oldest known signed watch dates from the same year.

The name took its present form in 1819, when François Constantin joined the Vacheron family as a partner. Constantin travelled widely to sell the firm's watches, and his motto, roughly to do better if possible, which is always possible, is still used by the house. In 1839 the company hired Georges-Auguste Leschot, whose machines for making interchangeable parts were an early step towards industrial watchmaking.

### What are Vacheron Constantin's main collections?

The Maltese cross, inspired by a component of the early winding mechanism, has been the brand's emblem since 1880. The modern collection rests on a few lines. Patrimony is the minimalist dress range; Traditionnelle carries classic complications; Overseas, launched in 1996, is the house's luxury sports watch with an integrated bracelet; and Historiques revives designs from the archives, such as the 222 of 1977.

### What is the most complicated Vacheron Constantin watch?

Vacheron Constantin is also known for extreme complications. Its Les Cabinotiers department makes unique pieces to order. The Berkley Grand Complication, unveiled in 2024 after eleven years of development, is a pocket watch with 63 complications, including a perpetual Chinese calendar. It took the record for the most complicated watch from the house's own reference 57260 of 2015.

### Who owns Vacheron Constantin?

The company has belonged to Richemont since 1996 and is based in Plan-les-Ouates, on the outskirts of Geneva. Most of its watches carry the Hallmark of Geneva, a quality and origin standard for movements assembled and regulated in the canton. Prices sit at the top of the market, alongside Patek Philippe and Audemars Piguet, the three houses often grouped as the holy trinity of Swiss watchmaking.

### Does Tick Ticker track Vacheron Constantin prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Vacheron Constantin's list prices sit at the top of the market, with the Overseas as the usual entry point to its sports watches.

## van-cleef-arpels

- name: Van Cleef & Arpels
- title: Van Cleef & Arpels watches: history and key facts
- description: Van Cleef & Arpels is a Parisian jeweller founded in 1896 by Alfred Van Cleef and Salomon Arpels.
- keywords: van cleef & arpels, lady arpels, poetic complications, jewellery watches
- status: written

Van Cleef & Arpels is a Parisian jeweller founded in 1896 by Alfred Van Cleef and Salomon Arpels. The house is known for its Mystery Setting and for poetic watches, including the Lady Arpels, which place storytelling and craft ahead of conventional timekeeping. It is a Richemont brand.

## vaucher-fleurier

- name: Vaucher manufacture Fleurier
- title: Vaucher manufacture Fleurier watches: history and key facts
- description: Vaucher Manufacture Fleurier is a Swiss movement maker established in 2003 in Fleurier.
- keywords: vaucher manufacture fleurier, haute horlogerie movements, fleurier
- status: written

Vaucher Manufacture Fleurier is a Swiss movement maker established in 2003 in Fleurier. It builds high-end calibres for other brands, including Parmigiani Fleurier.

## vertex-limited

- name: Vertex Watches Limited
- title: Vertex Watches Limited watches: history and key facts
- description: Vertex Watches Limited watch brand: key facts from the Tick Ticker registry.
- keywords: vertex watches limited, vertex watches limited watches
- status: stub

Vertex Watches Limited is a watch brand listed in the Tick Ticker registry. We hold no verified facts about it yet.

## vestal

- name: Vestal Watches
- title: Vestal Watches watches: history and key facts
- description: Vestal Watches watch brand: key facts from the Tick Ticker registry.
- keywords: vestal watches, vestal watches watches
- status: stub

Vestal Watches is a watch brand founded in 1997 and based in Costa Mesa, the United States.

## vostok-europe

- name: Vostok Europe
- title: Vostok Europe watches: history and key facts
- description: Vostok Europe watch brand: key facts from the Tick Ticker registry.
- keywords: vostok europe, vostok europe watches
- status: stub

Vostok Europe is a watch brand founded in 2003 and based in Vilnius, Lithuania.

## vostok

- name: Vostok watches
- title: Vostok watches watches: history and key facts
- description: Vostok is a Russian watch brand founded in 1942 and based in Chistopol.
- keywords: vostok, amphibia, komandirskie, russian watches
- status: written

Vostok is a Russian watch brand founded in 1942 and based in Chistopol. It is best known for the Amphibia diver and the Komandirskie military watch, loved by collectors for their rugged design and low prices.

## watchmatic

- name: WatchMatic
- title: WatchMatic watches: history and key facts
- description: WatchMatic watch brand: key facts from the Tick Ticker registry.
- keywords: watchmatic, watchmatic watches
- status: stub

WatchMatic is a watch brand founded in 2025 and based in Sheridan, the United States.

## west-end

- name: West End Watch Co
- title: West End Watch Co watches: history and key facts
- description: West End Watch Co watch brand: key facts from the Tick Ticker registry.
- keywords: west end watch co, west end watch co watches
- status: stub

West End Watch Co is a watch brand founded in 1886 and based in Leytron, Switzerland.

## wewood

- name: WeWOOD
- title: WeWOOD watches: history and key facts
- description: WeWOOD watch brand: key facts from the Tick Ticker registry.
- keywords: wewood, wewood watches
- status: stub

WeWOOD is a watch brand founded in 2009 and based in Lamporecchio, Italy.

## zenith

- name: Zenith
- title: Zenith watches: history, El Primero and Defy
- description: Zenith, founded in Le Locle in 1865, launched the El Primero in 1969, one of the first automatic chronographs, beating at 36,000 vibrations an hour.
- keywords: zenith, el primero, defy, chronomaster, pilot, high-frequency chronograph, le locle, lvmh
- status: reviewed

### When was Zenith founded?

Zenith was founded in 1865 in Le Locle, in the Neuchâtel mountains, by the 22-year-old Georges Favre-Jacot. He was among the first to bring every stage of watchmaking into a single factory, an approach that later earned Zenith its description as a manufacture. The name comes from a pocket-watch calibre of 1897 that became so successful it was adopted for the whole company in 1911.

Precision was the brand's focus. Zenith won more than 2,300 prizes in chronometry competitions, a record for the industry, and supplied pocket watches, marine chronometers and aviation instruments. Louis Blériot wore a Zenith on the first flight across the English Channel in 1909.

### What is the Zenith El Primero?

In 1969 Zenith introduced the El Primero, one of the first automatic chronograph movements and the first to beat at 36,000 vibrations an hour. That high frequency allows it to measure tenths of a second. The quartz crisis nearly ended it. In the 1970s the American owners ordered production stopped, but a technician, Charles Vermot, hid the tools and plans in an attic. They allowed production to resume in the 1980s. The El Primero later powered Rolex's Daytona for more than a decade.

### Who owns Zenith?

Zenith has belonged to LVMH since 1999. In recent years it has pushed the high-frequency idea further. The Defy El Primero 21 of 2017 measures hundredths of a second, and the Defy Lab introduced a monolithic silicon oscillator. The Chronomaster collection carries on the original El Primero design with its tricolour subdials, and the Pilot line nods to Zenith's aviation history.

The manufacture still operates from its historic site in Le Locle, a town listed by UNESCO for its watchmaking heritage. Zenith's prices sit between TAG Heuer and the top manufactures, and the El Primero gives it a strong reputation among chronograph collectors.

### Does Tick Ticker track Zenith prices?

Not yet. Tick Ticker's list-price tracker launches in January 2027 with daily official prices for 24 brands, including Cartier, Grand Seiko, Breitling and Longines, in Switzerland, France, the United Kingdom and the United States. Brands are added once their official prices can be checked reliably, and tracked references then appear on this page with links to their price history. Zenith's Chronomaster and Defy collections sit between TAG Heuer and the top manufactures on price.

## zeno-basel

- name: Zeno-Watch Basel
- title: Zeno-Watch Basel watches: history and key facts
- description: Zeno-Watch Basel is a Swiss watch brand founded in 1868 in Basel.
- keywords: zeno-watch basel, pilot watch, swiss watches
- status: written

Zeno-Watch Basel is a Swiss watch brand founded in 1868 in Basel. It is known for pilot watches and for Bauhaus-inspired design.
