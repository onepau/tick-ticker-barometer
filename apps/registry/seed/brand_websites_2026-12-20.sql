-- Brand websites from Paul's sheet brand-sites-2026-12-11 (20 Dec 2026), for brands
-- with no website in the registry. The address is the site the brand's domain ends up
-- on (shop subdomains and paths dropped); Paul's own edits in the sheet win. Brands
-- whose address looked doubtful are left out and listed at the end. Never overwrites
-- a website already set. Apply with
--   wrangler d1 execute baromontres --remote --yes --file apps/registry/seed/brand_websites_2026-12-20.sql

UPDATE brands SET website = 'https://1776atelier.com/', updated_at = datetime('now') WHERE slug = '1776-atelier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.adambenedict.com/', updated_at = datetime('now') WHERE slug = 'adam-benedict' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.agelocer.com/', updated_at = datetime('now') WHERE slug = 'agelocer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.airain.com/', updated_at = datetime('now') WHERE slug = 'airain' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://akhor.ch/', updated_at = datetime('now') WHERE slug = 'akhor' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.alainsilberstein.ch/', updated_at = datetime('now') WHERE slug = 'alain-silberstein' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://alcadus.com/', updated_at = datetime('now') WHERE slug = 'alcadus' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://alexisgarin.ch/', updated_at = datetime('now') WHERE slug = 'alexis-garin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://alpinawatches.com/', updated_at = datetime('now') WHERE slug = 'alpina' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://altowatches.com/', updated_at = datetime('now') WHERE slug = 'alto' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://amyeujeny.com/', updated_at = datetime('now') WHERE slug = 'amy-eujeny' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://angelus-watches.com/', updated_at = datetime('now') WHERE slug = 'angelus' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://anomawatches.com/', updated_at = datetime('now') WHERE slug = 'anoma' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://anonimo.com/', updated_at = datetime('now') WHERE slug = 'anonimo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://anordain.com/', updated_at = datetime('now') WHERE slug = 'anordain' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://antoine-preziuso.com/', updated_at = datetime('now') WHERE slug = 'antoine-preziuso' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://anton-suhanov.com/', updated_at = datetime('now') WHERE slug = 'anton-suhanov' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://aramedes.com/', updated_at = datetime('now') WHERE slug = 'aramedes' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://arminstrom.com/', updated_at = datetime('now') WHERE slug = 'armin-strom' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.arsenelippens.com/', updated_at = datetime('now') WHERE slug = 'arsene-lippens' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://artime.ch/', updated_at = datetime('now') WHERE slug = 'artime' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.artya.com/', updated_at = datetime('now') WHERE slug = 'artya' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.atelierdechronometrie.com/', updated_at = datetime('now') WHERE slug = 'atelier-de-chronometrie' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://atelier-holgur.com/', updated_at = datetime('now') WHERE slug = 'atelier-holgur' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://atelierwen.com/', updated_at = datetime('now') WHERE slug = 'atelier-wen' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://atowak.com/', updated_at = datetime('now') WHERE slug = 'atowak' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.avantist.ch/', updated_at = datetime('now') WHERE slug = 'avantist' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ba111od.com/', updated_at = datetime('now') WHERE slug = 'ba111od' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://badollet.com/', updated_at = datetime('now') WHERE slug = 'badollet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://balticwatches.com/', updated_at = datetime('now') WHERE slug = 'baltic' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://bchh.ch/', updated_at = datetime('now') WHERE slug = 'bchh' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://beaubleu-paris.com/', updated_at = datetime('now') WHERE slug = 'beaubleu' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://beauregard.ch/', updated_at = datetime('now') WHERE slug = 'beauregard' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://beijingwatches.com/', updated_at = datetime('now') WHERE slug = 'beijing' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://bellross.com/', updated_at = datetime('now') WHERE slug = 'bell-ross' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.benzingerwatches.com/', updated_at = datetime('now') WHERE slug = 'benzinger' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.berneron.ch/', updated_at = datetime('now') WHERE slug = 'berneron' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://lederertimepieces.com/', updated_at = datetime('now') WHERE slug = 'bernhard-lederer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.bijoumontre.ch/', updated_at = datetime('now') WHERE slug = 'bijoumontre' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://bimbu.ch/', updated_at = datetime('now') WHERE slug = 'bimbu' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.blancarre.com/', updated_at = datetime('now') WHERE slug = 'blancarre' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.bogneri.com/', updated_at = datetime('now') WHERE slug = 'bogneri' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://bombergwatches.com/', updated_at = datetime('now') WHERE slug = 'bomberg' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.boucheron.com/', updated_at = datetime('now') WHERE slug = 'boucheron' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.breguet.com/', updated_at = datetime('now') WHERE slug = 'breguet' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.bremont.com/', updated_at = datetime('now') WHERE slug = 'bremont' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://brivet-naudot.com/', updated_at = datetime('now') WHERE slug = 'brivet-naudot' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://buhlmannwatches.com/', updated_at = datetime('now') WHERE slug = 'buhlmann' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.cartier.com/', updated_at = datetime('now') WHERE slug = 'cartier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://century.ch/', updated_at = datetime('now') WHERE slug = 'century' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.ceonwatches.com/', updated_at = datetime('now') WHERE slug = 'ceon' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.champselyseeswatch.com/', updated_at = datetime('now') WHERE slug = 'champs-elysees' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.chansondavid.com/', updated_at = datetime('now') WHERE slug = 'chanson-david' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://charles-girardier.com/', updated_at = datetime('now') WHERE slug = 'charles-girardier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.charleszuber.com/', updated_at = datetime('now') WHERE slug = 'charles-zuber' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.charriol.com/', updated_at = datetime('now') WHERE slug = 'charriol' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.chaumet.com/', updated_at = datetime('now') WHERE slug = 'chaumet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://chevalleylebris.com/', updated_at = datetime('now') WHERE slug = 'chevalley-le-bris' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://chopinwatches.com/', updated_at = datetime('now') WHERE slug = 'chopin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.christianmoriggicreations.ch/', updated_at = datetime('now') WHERE slug = 'christian-moriggi-creations' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://chronoswiss.com/', updated_at = datetime('now') WHERE slug = 'chronoswiss' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://cigadesign.com/', updated_at = datetime('now') WHERE slug = 'ciga-design' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.cimier.com/', updated_at = datetime('now') WHERE slug = 'cimier' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://cleguer.com/', updated_at = datetime('now') WHERE slug = 'cleguer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://constantimewatches.com/', updated_at = datetime('now') WHERE slug = 'constantime' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.credor.com/', updated_at = datetime('now') WHERE slug = 'credor' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.cuervoysobrinos.com/', updated_at = datetime('now') WHERE slug = 'cuervo-y-sobrinos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://cvstos.com/', updated_at = datetime('now') WHERE slug = 'cvstos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.czapek.com/', updated_at = datetime('now') WHERE slug = 'czapek' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://d1milano.com/', updated_at = datetime('now') WHERE slug = 'd1-milano' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://dalkommwatches.com/', updated_at = datetime('now') WHERE slug = 'dalkomm' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.danielroth.com/', updated_at = datetime('now') WHERE slug = 'daniel-roth' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://david-van-heim.com/', updated_at = datetime('now') WHERE slug = 'david-van-heim' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.debethune.ch/', updated_at = datetime('now') WHERE slug = 'de-bethune' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://dehavilland.ch/', updated_at = datetime('now') WHERE slug = 'de-havilland' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://delance.com/', updated_at = datetime('now') WHERE slug = 'delance' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://delaneauwatches.com/', updated_at = datetime('now') WHERE slug = 'delaneau' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://depancel.com/', updated_at = datetime('now') WHERE slug = 'depancel' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://dewitt.ch/', updated_at = datetime('now') WHERE slug = 'dewitt' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://direnzowatches.com/', updated_at = datetime('now') WHERE slug = 'direnzo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.dominiquerenaud.com/', updated_at = datetime('now') WHERE slug = 'dominique-renaud' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://doxawatches.com/', updated_at = datetime('now') WHERE slug = 'doxa' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://dumoreau.com/', updated_at = datetime('now') WHERE slug = 'dumoreau' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://dunselmanwatchmaking.com/', updated_at = datetime('now') WHERE slug = 'dunselman-watchmaking' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.dwiss.com/', updated_at = datetime('now') WHERE slug = 'dwiss' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.edouardkoehn.com/', updated_at = datetime('now') WHERE slug = 'edouard-koehn' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.emilechouriet.com/', updated_at = datetime('now') WHERE slug = 'emile-chouriet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://evaleube.com/', updated_at = datetime('now') WHERE slug = 'eva-leube' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ezawatches.com/', updated_at = datetime('now') WHERE slug = 'eza' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.fpjourne.com/', updated_at = datetime('now') WHERE slug = 'f-p-journe' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.faberge.com/', updated_at = datetime('now') WHERE slug = 'faberge' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.fabianpellet.com/', updated_at = datetime('now') WHERE slug = 'fabian-pellet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://farer.com/', updated_at = datetime('now') WHERE slug = 'farer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://fearswatches.com/', updated_at = datetime('now') WHERE slug = 'fears' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://felipe-pikullik.de/', updated_at = datetime('now') WHERE slug = 'felipe-pikullik' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.ferdinandberthoud.ch/', updated_at = datetime('now') WHERE slug = 'ferdinand-berthoud' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://fionakruger.com/', updated_at = datetime('now') WHERE slug = 'fiona-kruger' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://formexwatch.com/', updated_at = datetime('now') WHERE slug = 'formex' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://francvila.ch/', updated_at = datetime('now') WHERE slug = 'franc-vila' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.franckmuller.com/', updated_at = datetime('now') WHERE slug = 'franck-muller' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.furlanmarri.com/', updated_at = datetime('now') WHERE slug = 'furlan-marri' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://gagalaboratorio.com/', updated_at = datetime('now') WHERE slug = 'gaga-laboratorio' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.gelfman.ch/', updated_at = datetime('now') WHERE slug = 'gelfman' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://geraldcharles.com/', updated_at = datetime('now') WHERE slug = 'gerald-charles' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://giulianomazzuoli.com/', updated_at = datetime('now') WHERE slug = 'giuliano-mazzuoli' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.glashuette-original.com/', updated_at = datetime('now') WHERE slug = 'glashutte-original' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://golayspierer.ch/', updated_at = datetime('now') WHERE slug = 'golay-spierer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.goswatches.com/', updated_at = datetime('now') WHERE slug = 'gos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://grandeur-usa.com/', updated_at = datetime('now') WHERE slug = 'grandeur-usa' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://greubelforsey.com/', updated_at = datetime('now') WHERE slug = 'greubel-forsey' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.gronefeld.com/', updated_at = datetime('now') WHERE slug = 'gronefeld' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://guebly.com/', updated_at = datetime('now') WHERE slug = 'guebly' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://h-moser.com/', updated_at = datetime('now') WHERE slug = 'h-moser' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.hanhart.com/', updated_at = datetime('now') WHERE slug = 'hanhart' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://hauterivewatches.com/', updated_at = datetime('now') WHERE slug = 'haute-rive' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.hautlence.com/', updated_at = datetime('now') WHERE slug = 'hautlence' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://hazemann-monnin.ch/', updated_at = datetime('now') WHERE slug = 'hazemann-monnin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://hegid.com/', updated_at = datetime('now') WHERE slug = 'hegid' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.helireymond.com/', updated_at = datetime('now') WHERE slug = 'heli-reymond' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://holthinrichs.com/', updated_at = datetime('now') WHERE slug = 'holthinrichs' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.horage.com/', updated_at = datetime('now') WHERE slug = 'horage' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.hublot.com/', updated_at = datetime('now') WHERE slug = 'hublot' AND website IS NULL; -- wikidata search, blocked our checker
UPDATE brands SET website = 'https://hvilina.com/', updated_at = datetime('now') WHERE slug = 'hvilina' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ianoswatches.com/', updated_at = datetime('now') WHERE slug = 'ianos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ibarra.ph/', updated_at = datetime('now') WHERE slug = 'ibarra' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ikepod.com/', updated_at = datetime('now') WHERE slug = 'ikepod' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.irowatches.com/', updated_at = datetime('now') WHERE slug = 'iro' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://isotopewatches.com/', updated_at = datetime('now') WHERE slug = 'isotope' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.itay-noy.com/', updated_at = datetime('now') WHERE slug = 'itay-noy' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.jnshapirowatches.com/', updated_at = datetime('now') WHERE slug = 'j-n-shapiro' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.jaeger-lecoultre.com/', updated_at = datetime('now') WHERE slug = 'jaeger-lecoultre' AND website IS NULL; -- wikidata search, blocked our checker
UPDATE brands SET website = 'https://jahan.ch/', updated_at = datetime('now') WHERE slug = 'jahan' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.jaquet-droz.com/', updated_at = datetime('now') WHERE slug = 'jaquet-droz' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.jeanmarcfleury.com/', updated_at = datetime('now') WHERE slug = 'jean-marc-fleury' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://juliencoudray1518.ch/', updated_at = datetime('now') WHERE slug = 'julien-coudray-1518' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://jurmowatches.com/', updated_at = datetime('now') WHERE slug = 'jurmo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.kallinichclaeys.com/', updated_at = datetime('now') WHERE slug = 'kallinich-claeys' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://kerbedanz.com/', updated_at = datetime('now') WHERE slug = 'kerbedanz' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.keytime.ch/', updated_at = datetime('now') WHERE slug = 'keytime' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://kikuchi-nakagawa.com/', updated_at = datetime('now') WHERE slug = 'kikuchi-nakagawa' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://kollokium.com/', updated_at = datetime('now') WHERE slug = 'kollokium' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://krayon.ch/', updated_at = datetime('now') WHERE slug = 'krayon' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://kuronotokyo.com/', updated_at = datetime('now') WHERE slug = 'kurono-tokyo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lainewatches.com/', updated_at = datetime('now') WHERE slug = 'laine' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lang-und-heyne.de/', updated_at = datetime('now') WHERE slug = 'lang-heyne' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://laurentferrier.ch/', updated_at = datetime('now') WHERE slug = 'laurent-ferrier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lerhone.com/', updated_at = datetime('now') WHERE slug = 'le-rhone' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lebois.com/', updated_at = datetime('now') WHERE slug = 'lebois' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lebondwatches.com/', updated_at = datetime('now') WHERE slug = 'lebond' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://ligurewatches.com/', updated_at = datetime('now') WHERE slug = 'ligure' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://lindewerdelin.com/', updated_at = datetime('now') WHERE slug = 'linde-werdelin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://lorcawatches.com/', updated_at = datetime('now') WHERE slug = 'lorca' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://loth.sg/', updated_at = datetime('now') WHERE slug = 'loth' AND website IS NULL; -- your edit in the sheet
UPDATE brands SET website = 'https://louismoinet.com/', updated_at = datetime('now') WHERE slug = 'louis-moinet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sopranawatches.com/', updated_at = datetime('now') WHERE slug = 'luca-soprana' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://luckyharvey.com/', updated_at = datetime('now') WHERE slug = 'lucky-harvey' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://lundis-bleus.com/', updated_at = datetime('now') WHERE slug = 'lundis-bleus' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.lyor.ch/', updated_at = datetime('now') WHERE slug = 'lyor' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://lyrique.ch/', updated_at = datetime('now') WHERE slug = 'lyrique' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://maganawatches.com/', updated_at = datetime('now') WHERE slug = 'magana' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.maghnam.com/', updated_at = datetime('now') WHERE slug = 'maghnam' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.magonwatches.com/', updated_at = datetime('now') WHERE slug = 'magon' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.maison-alcee.com/', updated_at = datetime('now') WHERE slug = 'maison-alcee' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.makinawatches.com/', updated_at = datetime('now') WHERE slug = 'makina' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://mandetbrote.com/', updated_at = datetime('now') WHERE slug = 'mandetbrote' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.mareawatches.com/', updated_at = datetime('now') WHERE slug = 'marea' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.marnaut.com/', updated_at = datetime('now') WHERE slug = 'marnaut' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.marvinwatches.com/', updated_at = datetime('now') WHERE slug = 'marvin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://massenalab.com/', updated_at = datetime('now') WHERE slug = 'massena-lab' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://matheytissot.com/', updated_at = datetime('now') WHERE slug = 'mathey-tissot' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.matthew-norman.com/', updated_at = datetime('now') WHERE slug = 'matthew-norman' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.mauronmusy.com/', updated_at = datetime('now') WHERE slug = 'mauron-musy' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.mbandf.com/', updated_at = datetime('now') WHERE slug = 'mb-f' AND website IS NULL; -- wikidata search, blocked our checker
UPDATE brands SET website = 'https://www.mcgonigle.ch/', updated_at = datetime('now') WHERE slug = 'mcgonigle' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.mecwatches.com/', updated_at = datetime('now') WHERE slug = 'mec' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.meccanicheveloci.com/', updated_at = datetime('now') WHERE slug = 'meccaniche-veloci' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://memorigin.com/', updated_at = datetime('now') WHERE slug = 'memorigin' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://mermont.ch/', updated_at = datetime('now') WHERE slug = 'mermont' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.mikieleta.ch/', updated_at = datetime('now') WHERE slug = 'miki-eleta' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://millclock.com/', updated_at = datetime('now') WHERE slug = 'millclock' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://millechron.ch/', updated_at = datetime('now') WHERE slug = 'millechron' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://minasewatches.com/', updated_at = datetime('now') WHERE slug = 'minase' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://mondaine.com/', updated_at = datetime('now') WHERE slug = 'mondaine' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://nallaneram.com/', updated_at = datetime('now') WHERE slug = 'nalla-neram' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.noduswatches.com/', updated_at = datetime('now') WHERE slug = 'nodus' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://nomos-glashuette.com/', updated_at = datetime('now') WHERE slug = 'nomos-glashutte' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://norqain.com/', updated_at = datetime('now') WHERE slug = 'norqain' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://oligowatches.com/', updated_at = datetime('now') WHERE slug = 'oligo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ollivier-saveo.ch/', updated_at = datetime('now') WHERE slug = 'ollivier-saveo' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://oscillon.ch/', updated_at = datetime('now') WHERE slug = 'oscillon' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://otsuka-lotec.com/', updated_at = datetime('now') WHERE slug = 'otsuka-lotec' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://outoforderwatches.com/', updated_at = datetime('now') WHERE slug = 'out-of-order' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://pageswatches.com/', updated_at = datetime('now') WHERE slug = 'pages' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.parris-dacosta-hayashima.com/', updated_at = datetime('now') WHERE slug = 'parris-dacosta-hayashima' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://paul-picot.com/', updated_at = datetime('now') WHERE slug = 'paul-picot' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://pequignet.com/', updated_at = datetime('now') WHERE slug = 'pequignet' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://petermann-bedat.com/', updated_at = datetime('now') WHERE slug = 'petermann-bedat' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://philippedufour.ch/', updated_at = datetime('now') WHERE slug = 'philippe-dufour' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.pierrejunod.com/', updated_at = datetime('now') WHERE slug = 'pierre-junod' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://qianguobiao.com/', updated_at = datetime('now') WHERE slug = 'qian-guobiao' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.quietclub.com/', updated_at = datetime('now') WHERE slug = 'quiet-club' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://raketa.com/', updated_at = datetime('now') WHERE slug = 'raketa' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.recwatches.com/', updated_at = datetime('now') WHERE slug = 'rec' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://remycools.com/', updated_at = datetime('now') WHERE slug = 'remy-cools' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://ressencewatches.com/', updated_at = datetime('now') WHERE slug = 'ressence' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.roberge.ch/', updated_at = datetime('now') WHERE slug = 'roberge' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.robertfils1630.com/', updated_at = datetime('now') WHERE slug = 'robert-fils-1630' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://romaingauthier.com/', updated_at = datetime('now') WHERE slug = 'romain-gauthier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.roshanmartin.ch/', updated_at = datetime('now') WHERE slug = 'roshan-martin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.rudissylva.ch/', updated_at = datetime('now') WHERE slug = 'rudis-sylva' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sufhelsinki.com/', updated_at = datetime('now') WHERE slug = 's-u-f-helsinki' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sainthonore.com/', updated_at = datetime('now') WHERE slug = 'saint-honore' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://santurcecollection.com/', updated_at = datetime('now') WHERE slug = 'santurce-collection' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sarcar.com/', updated_at = datetime('now') WHERE slug = 'sarcar' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.schwarz-etienne.ch/', updated_at = datetime('now') WHERE slug = 'schwarz-etienne' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://www.seiko.co.jp/', updated_at = datetime('now') WHERE slug = 'seiko' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://seltenwatch.com/', updated_at = datetime('now') WHERE slug = 'selten' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sequentworld.com/', updated_at = datetime('now') WHERE slug = 'sequent' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://shanghaiwatches.com/', updated_at = datetime('now') WHERE slug = 'shanghai' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://sherpawatches.com/', updated_at = datetime('now') WHERE slug = 'sherpa' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.shinola.com/', updated_at = datetime('now') WHERE slug = 'shinola' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://simonbrette.com/', updated_at = datetime('now') WHERE slug = 'simon-brette' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://simon-pierre-delord.com/', updated_at = datetime('now') WHERE slug = 'simon-pierre-delord' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://singerreimagined.com/', updated_at = datetime('now') WHERE slug = 'singer-reimagined' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.snyperwatches.com/', updated_at = datetime('now') WHERE slug = 'snyper' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://spaceonewatches.com/', updated_at = datetime('now') WHERE slug = 'spaceone' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://speake-marin.com/', updated_at = datetime('now') WHERE slug = 'speake-marin' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://stephanepierre.com/', updated_at = datetime('now') WHERE slug = 'stephane-pierre' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://stromwatches.com/', updated_at = datetime('now') WHERE slug = 'strom' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.swatch.com/', updated_at = datetime('now') WHERE slug = 'swatch' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://swiza.com/', updated_at = datetime('now') WHERE slug = 'swiza' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.sylvain-pinaud.com/', updated_at = datetime('now') WHERE slug = 'sylvain-pinaud' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://taoswatches.com/', updated_at = datetime('now') WHERE slug = 'taos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.technomarine.com/', updated_at = datetime('now') WHERE slug = 'technomarine' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.theunnamedsociety.com/', updated_at = datetime('now') WHERE slug = 'the-unnamed-society' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://thomasmercer.com/', updated_at = datetime('now') WHERE slug = 'thomas-mercer' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.prescher.ch/', updated_at = datetime('now') WHERE slug = 'thomas-prescher' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://tockr.com/', updated_at = datetime('now') WHERE slug = 'tockr' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.traser.com/', updated_at = datetime('now') WHERE slug = 'traser' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://trilobe.com/', updated_at = datetime('now') WHERE slug = 'trilobe' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.unimaticwatches.com/', updated_at = datetime('now') WHERE slug = 'unimatic' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.universalgeneve.com/', updated_at = datetime('now') WHERE slug = 'universal' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://urbanjurgensen.com/', updated_at = datetime('now') WHERE slug = 'urban-jurgensen' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://urwerk.com/', updated_at = datetime('now') WHERE slug = 'urwerk' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://utinam.fr/', updated_at = datetime('now') WHERE slug = 'utinam' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.valpin.com/', updated_at = datetime('now') WHERE slug = 'valpin' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://vanguart.com/', updated_at = datetime('now') WHERE slug = 'vanguart' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.vanthoff.swiss/', updated_at = datetime('now') WHERE slug = 'vant-hoff' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.venezianico.com/', updated_at = datetime('now') WHERE slug = 'venezianico' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://venividivici.ch/', updated_at = datetime('now') WHERE slug = 'veni-vidi-vici' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.ventura.ch/', updated_at = datetime('now') WHERE slug = 'ventura' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://versionwatches.com/', updated_at = datetime('now') WHERE slug = 'version' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.vianney-halter.com/', updated_at = datetime('now') WHERE slug = 'vianney-halter' AND website IS NULL; -- wikidata search
UPDATE brands SET website = 'https://vieren.co/', updated_at = datetime('now') WHERE slug = 'vieren' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.villemont.ch/', updated_at = datetime('now') WHERE slug = 'villemont' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.virageswatches.com/', updated_at = datetime('now') WHERE slug = 'virages' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://vogard.com/', updated_at = datetime('now') WHERE slug = 'vogard' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.voutilainen.ch/', updated_at = datetime('now') WHERE slug = 'voutilainen' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://voxelwatches.com/', updated_at = datetime('now') WHERE slug = 'voxel' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://watche.ch/', updated_at = datetime('now') WHERE slug = 'watche' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://watchmatic.com/', updated_at = datetime('now') WHERE slug = 'watchmatic' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://wolbrook.com/', updated_at = datetime('now') WHERE slug = 'wolbrook' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://yema.com/', updated_at = datetime('now') WHERE slug = 'yema' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://yosuke-sekiguchi.ch/', updated_at = datetime('now') WHERE slug = 'yosuke-sekiguchi' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://zannetti.com/', updated_at = datetime('now') WHERE slug = 'zannetti' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.zbioland.com/', updated_at = datetime('now') WHERE slug = 'zbioland' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://zeitwinkel.ch/', updated_at = datetime('now') WHERE slug = 'zeitwinkel' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://zeloswatches.com/', updated_at = datetime('now') WHERE slug = 'zelos' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://zentier.com/', updated_at = datetime('now') WHERE slug = 'zentier' AND website IS NULL; -- guess
UPDATE brands SET website = 'https://www.zltdwatches.com/', updated_at = datetime('now') WHERE slug = 'zltd' AND website IS NULL; -- guess

-- Left out for Paul to check:
--   219: streetcore219.com (site redirects to streetcore219.com; brand dormant)
--   bamford: www.bamford.com (bamford.com may be the fashion label, not Bamford watches)
--   beda-a: bedaa.com (guessed; site blocked our checker)
--   behrens: behrens.com (guessed; site blocked our checker)
--   bombardier: bombardier.com (common word: may be another company)
--   boss: boss.com (guessed; site blocked our checker)
--   chanel: chanel.com (guessed; site blocked our checker)
--   circula: circula.com (guessed; site blocked our checker)
--   concord: www.concord.ch (guessed; site blocked our checker)
--   damiani: damiani.com (guessed; site blocked our checker)
--   delhi-company: delhicompany.com (guessed; site blocked our checker)
--   dimier: www.bovet.com (www.dimier.ch redirects to www.bovet.com)
--   dior: dior.com (guessed; site blocked our checker)
--   drt: - (you blanked the website in the sheet)
--   enigma: www.enigma.com (common word: may be another company)
--   favre-leuba: favreleuba.com (guessed; site blocked our checker)
--   fleury: fleury.com (common word: may be another company)
--   garmin: www.garmin.com (common word: may be another company)
--   graham: grahamwatches.com (guessed; site blocked our checker)
--   habring2: habring2.com (guessed; site blocked our checker)
--   hajime-asaoka: pwtokyo.co.jp (pwtokyo.co.jp redirects to pwtokyo.co.jp)
--   hebe: hebe.com (guessed; site blocked our checker)
--   hermes: hermes.com (guessed; site blocked our checker)
--   horizon: horizonwatches.com (guessed; site blocked our checker)
--   horohan: horohan.com (guessed; site blocked our checker)
--   id: idwatches.com (guessed; site blocked our checker)
--   j-goodwin: jgoodwin.com (guessed; site blocked our checker)
--   kross-studio: marco-tedeschi.com (kross-studio.com redirects to marco-tedeschi.com)
--   kubernet: kubernet.com (guessed; site blocked our checker)
--   kudoke: kudokewatches.com (guessed; site blocked our checker)
--   l-leroy: www.l-leroy.com (guessed; site blocked our checker)
--   laventure: laventure.com (guessed; site blocked our checker)
--   louis-vuitton: louisvuitton.com (guessed; site blocked our checker)
--   m-a-d-editions: madeditions.com (guessed; site blocked our checker)
--   magellan: magellan.com (guessed; site blocked our checker)
--   marc-jenni: www.nobletime.com (marcjenni.com redirects to www.nobletime.com)
--   march-la-b: marchlab.com (guessed; site blocked our checker)
--   masa-s-pastime: masaspastime.com (guessed; site blocked our checker)
--   maurice-de-mauriac: mdm-watches.com (mauricedemauriac.com redirects to mdm-watches.com)
--   milleret: milleret.com (guessed; site blocked our checker)
--   minerva: www.minerva.com (minerva.com may not be the watch brand (now Montblanc))
--   monta: monta.com (common word: may be another company)
--   moonyang: moonyang.com (guessed; site blocked our checker)
--   mouawad: mouawad.ch (guessed; site blocked our checker)
--   nhc: - (you blanked the website in the sheet)
--   panerai: panerai.com (guessed; site blocked our checker)
--   patria: www.patria.ch (common word: may be another company)
--   peacock: peacock.ch (common word: may be another company)
--   prano: prano.com (guessed; site blocked our checker)
--   qannati: qannati.com (guessed; site blocked our checker)
--   ralph-lauren: ralphlauren.ch (guessed; site blocked our checker)
--   reservoir: reservoirwatches (your edit is not a full domain)
--   sinn: sinn.com (common word: may be another company)
--   squale: longislandwatch.com (squalewatches.com redirects to longislandwatch.com)
--   swarovski: swarovski.com (guessed; site blocked our checker)
--   tiffany: tiffany.com (guessed; site blocked our checker)
--   versace: versace.com (guessed; site blocked our checker)
--   vertex-limited: vertexlimited.com (guessed; site blocked our checker)
--   vitreum: vitreum.com (guessed; site blocked our checker)
--   voltime: voltime.com (guessed; site blocked our checker)
--   waltham: waltham.com (guessed; site blocked our checker)
--   yeslam: yeslam.com (guessed; site blocked our checker)
--   youhr: rolandgloor.com (youhr.ch redirects to rolandgloor.com)
