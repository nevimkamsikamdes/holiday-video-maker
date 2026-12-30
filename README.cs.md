# Holiday video maker

**Hoď do složky fotky a videa z dovolené. Claude vybere, sestříhá, rozhýbe a dá ti hotový film.**

*[English](README.md)*

<img src="docs/images/all-aboard.gif" alt="Čtyři kamarádi jeden po druhém naskáčou na loď a plují z Lisabonu na Madeiru" width="240" align="right">

Po každé dovolené zůstanou v telefonech stovky fotek a videí a film z nich nikdy nikdo neudělá. Tenhle projekt to udělá za tebe. Všechno naházíš do jedné složky, bez třídění. Odpovíš na čtyři otázky a dvěma větami napíšeš, co se dělo. Zbytek udělá [Claude Code](https://claude.com/claude-code) na tvém počítači.

Nemusíš umět stříhat ani programovat.

**[Pusť si ukázkový film](#ukázkový-film)** (45 vteřin, se zvukem).

## Co z toho vyleze

- **Opravdový film, ne prezentace fotek.** Nejlepší chvíle sestříhané do hudby, zpomalené záběry, rozdělená obrazovka, polaroidy, mapy a texty v tvém jazyce. Na výšku do telefonu, na šířku na televizi nebo čtverec.
- **Jsou v něm všichni.** Kamarádi jsou vystřižení z fotek, představí se jménem a při každém přesunu naskáčou na loď, do letadla, vlaku, autobusu, karavanu nebo auta.
- **Celá cesta na mapě**, se všemi zastávkami a kilometry.
- **Délka podle tebe:** minuta, 3 až 4 minuty, nebo 8 až 10 minut s kapitolami. Claude ti řekne, na co tvoje fotky stačí.
- **Skutečný zvuk**, když se někdo směje nebo něco řekne. Hudba v tu chvíli ustoupí.
- **Žádný nepořádek.** Snímky obrazovky, účtenky a rozmazané fotky zůstanou venku.
- **Změny vlastními slovy.** „Hudba je moc nahlas“, „vyhoď tu fotku s kloboukem“. Dostaneš novou verzi a stará zůstane.

<img src="docs/images/scenes.webp" alt="Šest obrázků z ukázkového filmu: název, letadlo, tři polaroidy, člověk představený jménem, mapa cesty a stěna fotek">

## Ukázkový film

Je z kreslených obrázků, aby tu nebyly ničí soukromé fotky. V tom tvém budou tvoje vlastní. Přehrávač začíná bez zvuku, zapni si ho dole. Když tu žádný přehrávač nevidíš, [stáhni si film](docs/demo.mp4).

https://github.com/user-attachments/assets/c95f4824-e686-4845-8e69-098344ea3554

## Co potřebuješ

- Počítač s Windows 10 nebo 11, nebo Mac.
- [Aplikaci Claude](https://claude.com/download) s placeným tarifem (Pro, Max, Ultra, Team nebo Enterprise).
- [Node.js](https://nodejs.org), verzi označenou LTS. Nainstaluj ji se vším tak, jak to nabídne.
- Volné místo na disku: 1 GB na nástroje a k tomu zhruba tolik, kolik zabírají tvoje fotky a videa.

## Jak začít

1. **Stáhni si projekt.** Nahoře na téhle stránce klikni na zelené tlačítko **Code**, pak **Download ZIP**, a rozbal ho třeba ve Stažených souborech. Ne v OneDrivu, iCloudu ani Dropboxu, ty by všechny fotky nahrály na internet. Často k nim patří i Plocha a Dokumenty. Když umíš git: `git clone https://github.com/nevimkamsikamdes/holiday-video-maker.git`
2. **Otevři ho v Claudovi.** V aplikaci Claude klikni na záložku **Code**, pod polem na zprávu vyber **Local**, pak **Open folder…** a najdi rozbalenou složku. Je to ta, ve které jsou přímo složky `drop-here` a `finished` (Windows rády rozbalí složku do složky). Claude se zeptá, jestli jí věříš.
3. **Napiš:** `Udělej mi video z dovolené.`

Claude si stáhne, co potřebuje (jen poprvé, trvá to pár minut), otevře ti složku `drop-here` na fotky a pak se zeptá:

| Otázka | Třeba |
|---|---|
| Jaký film? | minuta, 3 až 4 minuty, 8 až 10 minut, nebo krátký i dlouhý |
| Kde se na něj budeš dívat? | v telefonu, na televizi, na Instagramu |
| Jaká hudba? | tvoje písnička, jednoduchá od Clauda, nebo text pro Suno |
| Mají se lidé objevit jménem? | ano, nebo jen záběry |

Pak mu vlastními slovy napíšeš, kde jste byli, co se dělo, co ve filmu musí být, co tam být nemá a kdo je kdo. Když napíšeš `jeď`, rozhodne všechno sám.

Teď pracuje sám. Minutový film trvá asi hodinu, dlouhý několik hodin. Nech počítač zapnutý a aplikaci otevřenou. Film na tebe čeká ve složce `finished`.

## Rady

- **Nejlepší film je z původních souborů.** Stáhni fotky z telefonu kabelem, nebo exportuj originály z Fotek či Google Fotek. Kopie z WhatsAppu jsou malé a nemají datum ani místo. Soubory zip můžeš hodit rovnou do `drop-here`.
- **Vezmi si fotky i od ostatních.** Jinak ve filmu chybí ten, kdo fotí.
- **Hudba dělá půlku filmu.** Hoď do `drop-here` písničku, kterou máš rád. Když chceš film zveřejnit, musíš na ni mít právo. Písničky od Clauda můžeš použít kdekoli, jsou ale jednoduché.
- **Tvůj vlastní hlas** je lepší než každý počítačový. Namluv větu do diktafonu v telefonu, klidně několikrát, a nahrávku dej do `drop-here/voice`.
- **Spotřebuje to hodně z tvého tarifu.** Fotky prohlížejí malé modely, ale film režíruje ten nejsilnější. Když ti dojde limit, Claude později naváže tam, kde skončil. Když chceš šetřit, řekni mu: „Udělej film s menším úsilím“.

## Co se děje s tvými fotkami

Všechno je uložené a počítá se na tvém počítači. Žádná fotka, video ani film nejde na žádný web a git složky s tvými soubory přeskakuje, takže je nezveřejníš ani omylem.

**Claude ale tvoje obrázky musí vidět, aby z nich mohl vybírat.** Dostane malé kopie fotek a jednotlivé snímky z videí i s datem a místem, stejně jako kdybys je přiložil do chatu. Platí pro ně nastavení soukromí tvého účtu Claude. Co Claudovi ukázat nechceš, do `drop-here` nedávej.

Tvoje původní soubory Claude nikdy nemění. Stříhá a kreslí kolem tvých obrázků, žádné si nevymýšlí a neupravuje obličeje.

## Windows a Mac

Filmy vypadají na obou stejně. Liší se tohle:

| | Mac | Windows |
|---|---|---|
| Vystřihování lidí z fotek | nástroji Macu, nebo jako na Windows | modelem zdarma, Claude se zeptá, než těch 330 MB stáhne |
| Hledání dobrých míst ve zvuku | řeč, smích, jásot | řeč |
| Hudba a zvuky | navíc ty z iMovie, když ho máš | tvoje písničky a ty od Clauda |
| Emoji | od Applu | od Googlu |

## Když něco nejde

- **Claude nemůže najít Node.js:** nainstaluj ho, pak aplikaci Claude úplně zavři a znovu otevři.
- **Je to projektem, nebo mými fotkami?** Řekni Claudovi: „Udělej ukázkový film“. Je z kreslených obrázků a ukáže, jestli všechno funguje. Rychlému počítači trvá minutu nebo dvě, starému bez grafické karty až půl hodiny.
- **Něco jiného:** napiš to do [Issues](https://github.com/nevimkamsikamdes/holiday-video-maker/issues). Soukromé fotky tam prosím nedávej.

## Pro ty, kdo se chtějí podívat dovnitř

Pravidla jsou v [CLAUDE.md](CLAUDE.md), postup od fotek k filmu ve [skillu `make-video`](.claude/skills/make-video/SKILL.md), dva pomocníci a režisér v [.claude/agents](.claude/agents). Režisér píše ke každému filmu jeden seznam, popisuje ho [docs/EDITING.md](docs/EDITING.md) a [docs/example.json](docs/example.json) je ten od ukázkového filmu. Nástroje ve složce `tools` z něj udělají film přes [Remotion](https://remotion.dev) a [FFmpeg](https://ffmpeg.org). Tyhle soubory jsou anglicky, s Claudem ale mluvíš česky.

```
npm install
node tools/demo.mjs
npm test
```

## Licence

[MIT](LICENSE): používej, měň a sdílej zdarma.

Projekt stojí na jiných projektech s vlastními licencemi, jsou v [THIRD-PARTY.md](THIRD-PARTY.md). Jednu je dobré znát: Remotion, který filmy kreslí, je zdarma pro lidi, pro firmy do tří lidí a pro neziskovky. Větší firmy potřebují [placenou licenci](https://remotion.dev/license).

Tohle je projekt pro radost. S firmou Anthropic nemá nic společného, jen všechnu práci dělá Claude.
