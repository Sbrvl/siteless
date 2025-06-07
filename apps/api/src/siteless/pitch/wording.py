"""The sentences of the template pitches, per language (decision D24: pitches are free).

Each pitch is assembled from these sentences by templates.py. Placeholders: {name}, {city},
{in_city} ("in the city" in French, Italian and Portuguese, with its article: au Havre),
{rating}, {reviews}, {platform} and {search} (a quoted search such as "plumber Laval"). A
sentence that names a fact is only used when that fact is known. No sentence states anything
about the business beyond its facts: no prices, years, awards, owners or superlatives.

Formal address throughout (vous, Sie, usted, u, Lei); Spanish and Portuguese avoid words that
differ between Europe and the Americas.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

from siteless.models import SourceName

# How strong the reviews are: plain is not mentioned at all.
Tier = Literal["rated", "popular"]
# What is missing: no website (as the source shows it), a known social page, or another link.
Gap = Literal["none_serper", "none_osm", "social", "other"]


@dataclass(frozen=True, kw_only=True)
class Wording:
    quotes: tuple[str, str]
    decimal: str
    thousands: str
    subject: str
    greeting: str
    found: Mapping[SourceName, str]
    praise: Mapping[Tier, str]
    gap: Mapping[Gap, str]
    why_search: str
    why_social: str
    why_generic: str
    offer: str
    ask: str
    closing: str
    call_open: Mapping[SourceName, str]
    call_gap: Mapping[Gap, str]
    call_offer: str
    call_ask: str
    point_gap: Mapping[Gap, str]
    point_praise: Mapping[Tier, str]
    point_search: str
    point_generic: str
    point_ask: str
    # The word a customer types to find the trade, per siteless category; a missing category
    # (or "other") uses the sentences without a search.
    terms: Mapping[str, str]
    # Countries where people search with another word, e.g. "plomero" outside Spain.
    term_overrides: Mapping[str, Mapping[str, str]]


EN = Wording(
    quotes=("“", "”"),
    decimal=".",
    thousands=",",
    subject="A website for {name}",
    greeting="Hello,",
    found={
        "serper": "I came across {name} in {city} on Google Maps.",
        "osm": "I came across {name} while looking at local businesses in {city}.",
    },
    praise={
        "rated": "Your customers rate you {rating} stars across {reviews} reviews.",
        "popular": "{reviews} reviews with an average of {rating} stars is a reputation worth showing to new customers.",
    },
    gap={
        "none_serper": "Your listing doesn't link to a website, though.",
        "none_osm": "I couldn't find a website for you, though.",
        "social": "The only link I found is your {platform} page, not a website of your own.",
        "other": "The only link I found points to another platform, not a website of your own.",
    },
    why_search="When someone nearby searches for {search}, a site of your own helps them choose you and get in touch.",
    why_social="Not every customer uses {platform}, and a site of your own is easier to find on Google.",
    why_generic="A simple website helps people nearby find you, trust you and get in touch.",
    offer="I build fast, simple websites for local businesses: your services, opening hours and phone number on one page that works well on a phone.",
    ask="Would you be open to a short call this week to see whether that would be useful for you?",
    closing="Kind regards,",
    call_open={
        "serper": "Hello, I'm calling about the Google Maps listing for {name} in {city}.",
        "osm": "Hello, I'm calling about {name} in {city}.",
    },
    call_gap={
        "none_serper": "I noticed it doesn't link to a website.",
        "none_osm": "I couldn't find a website for you.",
        "social": "I noticed the only link goes to your {platform} page.",
        "other": "I noticed the only link goes to another platform.",
    },
    call_offer="I build simple websites for local businesses.",
    call_ask="Do you have a minute?",
    point_gap={
        "none_serper": "The Google Maps listing has no website link, so people who find you there have nowhere to read more.",
        "none_osm": "I couldn't find a website for {name}, so new customers have little to go on.",
        "social": "Today the only link goes to your {platform} page; customers who don't use {platform} see very little.",
        "other": "Today the only link goes to another platform, not to a site you own.",
    },
    point_praise={
        "rated": "Your rating of {rating} stars from {reviews} reviews would sit well on a homepage.",
        "popular": "{reviews} reviews averaging {rating} stars belong on a homepage of your own.",
    },
    point_search="People searching for {search} compare a few businesses; a site helps them pick you.",
    point_generic="A site with your services, hours and phone number answers questions before people call.",
    point_ask="I can email you an example and call back later this week.",
    terms={
        "plumber": "plumber",
        "electrician": "electrician",
        "hvac": "HVAC",
        "roofer": "roofer",
        "locksmith": "locksmith",
        "painter": "house painter",
        "landscaper": "landscaper",
        "cleaning": "cleaning service",
        "moving": "movers",
        "contractor": "contractor",
        "auto_repair": "auto repair",
        "barber": "barber",
        "nail_salon": "nail salon",
        "hair_salon": "hair salon",
        "beauty_spa": "beauty salon",
        "cafe": "cafe",
        "bakery": "bakery",
        "bar": "bar",
        "restaurant": "restaurant",
        "dentist": "dentist",
        "physiotherapy": "physiotherapist",
        "veterinarian": "vet",
        "pet_grooming": "dog groomer",
        "clinic": "clinic",
        "fitness": "gym",
        "lawyer": "lawyer",
        "accountant": "accountant",
        "real_estate": "real estate agent",
        "photographer": "photographer",
    },
    term_overrides={
        "GB": {
            "hair_salon": "hairdresser",
            "auto_repair": "garage",
            "moving": "removals",
            "real_estate": "estate agent",
            "lawyer": "solicitor",
            "hvac": "heating engineer",
            "contractor": "builder",
        },
        "IE": {"hair_salon": "hairdresser", "auto_repair": "garage", "lawyer": "solicitor"},
    },
)

FR = Wording(
    quotes=("« ", " »"),
    decimal=",",
    thousands="\u00a0",
    subject="Un site web pour {name}",
    greeting="Bonjour,",
    found={
        "serper": "J'ai découvert {name}, {in_city}, sur Google Maps.",
        "osm": "J'ai découvert {name} en cherchant des entreprises locales {in_city}.",
    },
    praise={
        "rated": "Vos {reviews} avis vous donnent une moyenne de {rating} étoiles.",
        "popular": "{reviews} avis avec une moyenne de {rating} étoiles : c'est une réputation qui mérite d'être mise en avant auprès de nouveaux clients.",
    },
    gap={
        "none_serper": "Votre fiche ne renvoie toutefois vers aucun site web.",
        "none_osm": "Je n'ai toutefois trouvé aucun site web à votre nom.",
        "social": "Le seul lien que j'ai trouvé mène à votre page {platform}, pas à un site qui vous appartient.",
        "other": "Le seul lien que j'ai trouvé mène vers une autre plateforme, pas vers un site qui vous appartient.",
    },
    why_search="Quand une personne à proximité cherche {search}, un site bien à vous l'aide à vous choisir et à vous contacter.",
    why_social="Tous vos clients n'utilisent pas {platform}, et un site bien à vous se trouve plus facilement sur Google.",
    why_generic="Un site simple aide les gens des environs à vous trouver, à vous faire confiance et à vous contacter.",
    offer="Je crée des sites web rapides et simples pour les entreprises locales : vos services, vos horaires et votre numéro de téléphone sur une seule page, bien lisible sur mobile.",
    ask="Seriez-vous disponible pour un court appel cette semaine, afin de voir si cela pourrait vous être utile ?",
    closing="Bien cordialement,",
    call_open={
        "serper": "Bonjour, je vous appelle au sujet de la fiche Google Maps de {name}, {in_city}.",
        "osm": "Bonjour, je vous appelle au sujet de {name}, {in_city}.",
    },
    call_gap={
        "none_serper": "J'ai remarqué qu'elle ne renvoie vers aucun site web.",
        "none_osm": "Je n'ai trouvé aucun site web à votre nom.",
        "social": "J'ai vu que le seul lien mène à votre page {platform}.",
        "other": "J'ai vu que le seul lien mène vers une autre plateforme.",
    },
    call_offer="Je crée des sites web simples pour les entreprises locales.",
    call_ask="Auriez-vous une minute ?",
    point_gap={
        "none_serper": "La fiche Google Maps n'a pas de lien vers un site : les personnes qui vous y trouvent ne peuvent pas en savoir plus.",
        "none_osm": "Je n'ai trouvé aucun site pour {name} : les nouveaux clients ont peu d'informations sur vous.",
        "social": "Aujourd'hui, le seul lien mène à votre page {platform} ; les clients qui n'utilisent pas {platform} n'y voient pas grand-chose.",
        "other": "Aujourd'hui, le seul lien mène vers une autre plateforme, pas vers un site qui vous appartient.",
    },
    point_praise={
        "rated": "Votre moyenne de {rating} étoiles, obtenue sur {reviews} avis, aurait toute sa place sur une page d'accueil.",
        "popular": "{reviews} avis avec une moyenne de {rating} étoiles mériteraient une place sur votre propre site.",
    },
    point_search="Les gens qui cherchent {search} comparent plusieurs entreprises ; un site les aide à vous choisir.",
    point_generic="Un site avec vos services, vos horaires et votre numéro répond aux questions avant même l'appel.",
    point_ask="Je peux vous envoyer un exemple par e-mail et vous rappeler plus tard cette semaine.",
    terms={
        "plumber": "plombier",
        "electrician": "électricien",
        "roofer": "couvreur",
        "locksmith": "serrurier",
        "painter": "peintre en bâtiment",
        "landscaper": "paysagiste",
        "cleaning": "entreprise de nettoyage",
        "moving": "déménageur",
        "auto_repair": "garage automobile",
        "barber": "barbier",
        "nail_salon": "onglerie",
        "hair_salon": "coiffeur",
        "beauty_spa": "institut de beauté",
        "cafe": "café",
        "bakery": "boulangerie",
        "bar": "bar",
        "restaurant": "restaurant",
        "dentist": "dentiste",
        "physiotherapy": "kinésithérapeute",
        "veterinarian": "vétérinaire",
        "pet_grooming": "toiletteur",
        "fitness": "salle de sport",
        "lawyer": "avocat",
        "accountant": "expert-comptable",
        "real_estate": "agence immobilière",
        "photographer": "photographe",
    },
    term_overrides={
        "CA": {
            "physiotherapy": "physiothérapeute",
            "nail_salon": "salon d'ongles",
            "accountant": "comptable",
            "fitness": "gym",
        },
        "BE": {"accountant": "comptable"},
        "CH": {"physiotherapy": "physiothérapeute", "accountant": "fiduciaire"},
    },
)

DE = Wording(
    quotes=("„", "“"),
    decimal=",",
    thousands=".",
    subject="Eine Website für {name}",
    greeting="Guten Tag,",
    # Lower case: a German letter goes on in lower case after the comma of the greeting.
    found={
        "serper": "ich bin bei Google Maps auf {name} in {city} gestoßen.",
        "osm": "ich bin bei der Suche nach Betrieben in {city} auf {name} gestoßen.",
    },
    praise={
        "rated": "Sie haben {rating} Sterne bei {reviews} Bewertungen.",
        "popular": "{reviews} Bewertungen mit durchschnittlich {rating} Sternen: Das ist ein Ruf, den auch neue Kunden sehen sollten.",
    },
    gap={
        "none_serper": "Ihr Eintrag enthält allerdings keinen Link zu einer Website.",
        "none_osm": "Eine Website von Ihnen habe ich allerdings nicht gefunden.",
        "social": "Der einzige Link, den ich gefunden habe, führt zu Ihrer {platform}-Seite, nicht zu einer eigenen Website.",
        "other": "Der einzige Link, den ich gefunden habe, führt zu einer anderen Plattform, nicht zu einer eigenen Website.",
    },
    why_search="Wenn jemand in der Nähe nach {search} sucht, hilft eine eigene Website Interessenten, sich für Sie zu entscheiden und Kontakt aufzunehmen.",
    why_social="Nicht alle Kunden nutzen {platform}, und eine eigene Website ist bei Google leichter zu finden.",
    why_generic="Eine einfache Website hilft Menschen in der Nähe, Sie zu finden, Ihnen zu vertrauen und Kontakt aufzunehmen.",
    offer="Ich erstelle schnelle, einfache Websites für lokale Betriebe: Ihre Leistungen, Öffnungszeiten und Telefonnummer auf einer Seite, die auch auf dem Smartphone gut funktioniert.",
    ask="Hätten Sie diese Woche Zeit für ein kurzes Telefonat, um zu sehen, ob das für Sie interessant ist?",
    closing="Viele Grüße",
    call_open={
        "serper": "Guten Tag, ich rufe wegen des Google-Maps-Eintrags von {name} in {city} an.",
        "osm": "Guten Tag, ich rufe wegen {name} in {city} an.",
    },
    call_gap={
        "none_serper": "Mir ist aufgefallen, dass er auf keine Website verlinkt.",
        "none_osm": "Ich habe keine Website von Ihnen gefunden.",
        "social": "Mir ist aufgefallen, dass der einzige Link zu Ihrer {platform}-Seite führt.",
        "other": "Mir ist aufgefallen, dass der einzige Link zu einer anderen Plattform führt.",
    },
    call_offer="Ich erstelle einfache Websites für lokale Betriebe.",
    call_ask="Haben Sie kurz Zeit?",
    point_gap={
        "none_serper": "Der Google-Maps-Eintrag hat keinen Link zu einer Website, Interessenten finden dort also keine weiteren Informationen.",
        "none_osm": "Ich habe keine Website von {name} gefunden, neue Kunden erfahren also wenig über Sie.",
        "social": "Bisher führt der einzige Link zu Ihrer {platform}-Seite; wer {platform} nicht nutzt, sieht kaum etwas.",
        "other": "Bisher führt der einzige Link zu einer anderen Plattform, nicht zu einer eigenen Website.",
    },
    point_praise={
        "rated": "Ihre {rating} Sterne bei {reviews} Bewertungen würden sich auf einer Startseite gut machen.",
        "popular": "{reviews} Bewertungen mit durchschnittlich {rating} Sternen gehören auf eine eigene Startseite.",
    },
    point_search="Wer nach {search} sucht, vergleicht mehrere Betriebe; eine Website hilft Interessenten, sich für Sie zu entscheiden.",
    point_generic="Eine Website mit Leistungen, Öffnungszeiten und Telefonnummer beantwortet Fragen schon vor dem Anruf.",
    point_ask="Ich kann Ihnen ein Beispiel per E-Mail schicken und mich später in der Woche noch einmal melden.",
    terms={
        "plumber": "Klempner",
        "electrician": "Elektriker",
        "hvac": "Heizungsbauer",
        "roofer": "Dachdecker",
        "locksmith": "Schlüsseldienst",
        "painter": "Malerbetrieb",
        "landscaper": "Gartenbau",
        "cleaning": "Reinigungsfirma",
        "moving": "Umzugsfirma",
        "contractor": "Bauunternehmen",
        "auto_repair": "Autowerkstatt",
        "barber": "Barbershop",
        "nail_salon": "Nagelstudio",
        "hair_salon": "Friseur",
        "beauty_spa": "Kosmetikstudio",
        "cafe": "Café",
        "bakery": "Bäckerei",
        "bar": "Bar",
        "restaurant": "Restaurant",
        "dentist": "Zahnarzt",
        "physiotherapy": "Physiotherapie",
        "veterinarian": "Tierarzt",
        "pet_grooming": "Hundesalon",
        "clinic": "Arztpraxis",
        "fitness": "Fitnessstudio",
        "lawyer": "Rechtsanwalt",
        "accountant": "Steuerberater",
        "real_estate": "Immobilienmakler",
        "photographer": "Fotograf",
    },
    term_overrides={
        "AT": {"plumber": "Installateur"},
        "CH": {"plumber": "Sanitär", "hair_salon": "Coiffeur"},
    },
)

ES = Wording(
    quotes=("«", "»"),
    decimal=",",
    thousands=".",
    subject="Una página web para {name}",
    greeting="Hola:",
    found={
        "serper": "Encontré {name} en Google Maps buscando negocios locales en {city}.",
        "osm": "Encontré {name} buscando negocios locales en {city}.",
    },
    praise={
        "rated": "Sus clientes le dan {rating} estrellas en {reviews} reseñas.",
        "popular": "{reviews} reseñas con un promedio de {rating} estrellas: es una reputación que vale la pena mostrar a nuevos clientes.",
    },
    gap={
        "none_serper": "Sin embargo, su ficha no enlaza a ningún sitio web.",
        "none_osm": "Sin embargo, no encontré ningún sitio web suyo.",
        "social": "El único enlace que encontré lleva a su página de {platform}, no a un sitio web propio.",
        "other": "El único enlace que encontré lleva a otra plataforma, no a un sitio web propio.",
    },
    why_search="Cuando alguien de la zona busca {search}, un sitio propio hace más fácil elegir su negocio y ponerse en contacto con usted.",
    why_social="No todos sus clientes usan {platform}, y un sitio propio es más fácil de encontrar en Google.",
    why_generic="Un sitio web sencillo ayuda a la gente de la zona a encontrar su negocio, confiar en él y ponerse en contacto con usted.",
    offer="Creo sitios web rápidos y sencillos para negocios locales: sus servicios, su horario y su teléfono en una sola página que se ve bien en cualquier smartphone.",
    ask="¿Le parece bien que hablemos brevemente por teléfono esta semana para ver si le puede ser útil?",
    closing="Saludos cordiales,",
    call_open={
        "serper": "Hola, llamo por la ficha de Google Maps de {name}, en {city}.",
        "osm": "Hola, llamo en relación con {name}, en {city}.",
    },
    call_gap={
        "none_serper": "Veo que no enlaza a ningún sitio web.",
        "none_osm": "No encontré ningún sitio web suyo.",
        "social": "Veo que el único enlace lleva a su página de {platform}.",
        "other": "Veo que el único enlace lleva a otra plataforma.",
    },
    call_offer="Creo sitios web sencillos para negocios locales.",
    call_ask="¿Tiene un minuto?",
    point_gap={
        "none_serper": "La ficha de Google Maps no enlaza a ningún sitio web, así que quien la ve no tiene dónde informarse más.",
        "none_osm": "No encontré ningún sitio web de {name}, así que los nuevos clientes tienen poca información.",
        "social": "Hoy el único enlace lleva a su página de {platform}; quien no usa {platform} ve muy poco.",
        "other": "Hoy el único enlace lleva a otra plataforma, no a un sitio propio.",
    },
    point_praise={
        "rated": "Sus {rating} estrellas en {reviews} reseñas quedarían muy bien en una página de inicio.",
        "popular": "{reviews} reseñas con un promedio de {rating} estrellas merecen estar en su propia página de inicio.",
    },
    point_search="Quien busca {search} compara varios negocios; un sitio web ayuda a que elija el suyo.",
    point_generic="Un sitio con sus servicios, horario y teléfono responde a las preguntas antes de la llamada.",
    point_ask="Puedo enviarle un ejemplo por correo y volver a llamar a lo largo de esta semana.",
    terms={
        "plumber": "fontanero",
        "electrician": "electricista",
        "locksmith": "cerrajero",
        "painter": "pintor",
        "landscaper": "jardinero",
        "cleaning": "empresa de limpieza",
        "moving": "mudanzas",
        "auto_repair": "taller mecánico",
        "barber": "barbería",
        "nail_salon": "salón de uñas",
        "hair_salon": "peluquería",
        "beauty_spa": "centro de estética",
        "cafe": "cafetería",
        "bakery": "panadería",
        "bar": "bar",
        "restaurant": "restaurante",
        "dentist": "dentista",
        "physiotherapy": "fisioterapeuta",
        "veterinarian": "veterinario",
        "pet_grooming": "peluquería canina",
        "clinic": "clínica",
        "fitness": "gimnasio",
        "lawyer": "abogado",
        "accountant": "gestoría",
        "real_estate": "inmobiliaria",
        "photographer": "fotógrafo",
    },
    term_overrides={
        country: {"plumber": "plomero", "accountant": "contador"}
        for country in ("MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "BO", "UY", "PY", "US")
    },
)

PT = Wording(
    quotes=("“", "”"),
    decimal=",",
    thousands=".",
    subject="Um site para {name}",
    greeting="Olá,",
    found={
        "serper": "Encontrei a sua empresa, {name}, no Google Maps ao procurar negócios locais {in_city}.",
        "osm": "Encontrei a sua empresa, {name}, ao procurar negócios locais {in_city}.",
    },
    praise={
        "rated": "São {rating} estrelas em {reviews} avaliações.",
        "popular": "{reviews} avaliações com uma média de {rating} estrelas: é uma reputação que merece ser mostrada a novos clientes.",
    },
    gap={
        "none_serper": "No entanto, o seu perfil no Google Maps não tem link para nenhum site.",
        "none_osm": "No entanto, não encontrei nenhum site próprio.",
        "social": "O único link que encontrei leva à sua página do {platform}, não a um site próprio.",
        "other": "O único link que encontrei leva a outra plataforma, não a um site próprio.",
    },
    why_search="Quando alguém por perto pesquisa {search}, um site próprio ajuda essa pessoa a escolher o seu negócio.",
    why_social="Nem todos os clientes usam o {platform}, e um site próprio é mais fácil de encontrar no Google.",
    why_generic="Um site simples ajuda as pessoas por perto a encontrar o seu negócio e a confiar nele.",
    offer="Crio sites rápidos e simples para empresas locais: os seus serviços, horário e telefone numa única página, fácil de consultar no smartphone.",
    ask="Teria disponibilidade para uma conversa rápida por telefone esta semana, para ver se isto lhe pode ser útil?",
    closing="Cordialmente,",
    call_open={
        "serper": "Olá, ligo por causa do perfil da sua empresa, {name}, no Google Maps, {in_city}.",
        "osm": "Olá, ligo por causa da sua empresa, {name}, {in_city}.",
    },
    call_gap={
        "none_serper": "Reparei que não tem link para nenhum site.",
        "none_osm": "Não encontrei nenhum site próprio.",
        "social": "Reparei que o único link leva à sua página do {platform}.",
        "other": "Reparei que o único link leva a outra plataforma.",
    },
    call_offer="Crio sites simples para empresas locais.",
    call_ask="Tem um minuto?",
    point_gap={
        "none_serper": "O perfil no Google Maps não tem link para um site, por isso quem o encontra lá não consegue saber mais sobre o seu negócio.",
        "none_osm": "Não encontrei nenhum site próprio, por isso os novos clientes têm pouca informação.",
        "social": "Hoje o único link leva à sua página do {platform}; quem não usa o {platform} vê muito pouco.",
        "other": "Hoje o único link leva a outra plataforma, não a um site próprio.",
    },
    point_praise={
        "rated": "As suas {rating} estrelas em {reviews} avaliações ficariam muito bem numa página inicial.",
        "popular": "{reviews} avaliações com uma média de {rating} estrelas merecem estar na sua própria página inicial.",
    },
    point_search="Quem pesquisa {search} compara várias empresas; um site ajuda a escolher a sua.",
    point_generic="Um site com os seus serviços, horário e telefone responde às dúvidas antes da chamada.",
    point_ask="Posso mandar um exemplo por e-mail e voltar a ligar ainda esta semana.",
    terms={
        "plumber": "canalizador",
        "electrician": "eletricista",
        "locksmith": "serralheiro",
        "painter": "pintor",
        "landscaper": "jardineiro",
        "cleaning": "empresa de limpeza",
        "moving": "mudanças",
        "auto_repair": "oficina mecânica",
        "barber": "barbearia",
        "nail_salon": "manicure",
        "hair_salon": "cabeleireiro",
        "beauty_spa": "centro de estética",
        "cafe": "café",
        "bakery": "padaria",
        "restaurant": "restaurante",
        "dentist": "dentista",
        "physiotherapy": "fisioterapeuta",
        "veterinarian": "veterinário",
        "clinic": "clínica",
        "fitness": "ginásio",
        "lawyer": "advogado",
        "accountant": "contabilista",
        "real_estate": "imobiliária",
        "photographer": "fotógrafo",
    },
    term_overrides={
        "BR": {
            "plumber": "encanador",
            "locksmith": "chaveiro",
            "fitness": "academia",
            "accountant": "contador",
            "beauty_spa": "salão de beleza",
            "pet_grooming": "banho e tosa",
        },
    },
)

IT = Wording(
    quotes=("«", "»"),
    decimal=",",
    thousands=".",
    subject="Un sito web per {name}",
    greeting="Buongiorno,",
    found={
        "serper": "Ho trovato {name} su Google Maps cercando attività locali {in_city}.",
        "osm": "Ho trovato {name} cercando attività locali {in_city}.",
    },
    praise={
        "rated": "I suoi clienti le danno {rating} stelle su {reviews} recensioni.",
        "popular": "{reviews} recensioni con una media di {rating} stelle: è una reputazione che merita di essere mostrata ai nuovi clienti.",
    },
    gap={
        "none_serper": "La sua scheda, però, non rimanda a nessun sito web.",
        "none_osm": "Non ho trovato, però, nessun sito web della sua attività.",
        "social": "L'unico link che ho trovato porta alla sua pagina {platform}, non a un sito tutto suo.",
        "other": "L'unico link che ho trovato porta a un'altra piattaforma, non a un sito tutto suo.",
    },
    why_search="Quando qualcuno in zona cerca {search}, un sito proprio lo aiuta a scegliere la sua attività e a contattarla.",
    why_social="Non tutti i clienti usano {platform}, e un sito tutto suo si trova più facilmente su Google.",
    why_generic="Un sito semplice aiuta le persone della zona a trovarla, a fidarsi di lei e a contattarla.",
    offer="Realizzo siti web veloci e semplici per attività locali: i suoi servizi, gli orari e il numero di telefono su un'unica pagina, ben leggibile dallo smartphone.",
    ask="Sarebbe disponibile per una breve telefonata questa settimana, per capire se può esserle utile?",
    closing="Cordiali saluti,",
    call_open={
        "serper": "Buongiorno, la chiamo per la scheda Google Maps di {name}, {in_city}.",
        "osm": "Buongiorno, la chiamo a proposito di {name}, {in_city}.",
    },
    call_gap={
        "none_serper": "Ho notato che non rimanda a nessun sito web.",
        "none_osm": "Non ho trovato nessun sito web della sua attività.",
        "social": "Ho notato che l'unico link porta alla sua pagina {platform}.",
        "other": "Ho notato che l'unico link porta a un'altra piattaforma.",
    },
    call_offer="Realizzo siti web semplici per attività locali.",
    call_ask="Ha un minuto?",
    point_gap={
        "none_serper": "La scheda Google Maps non ha un link a un sito, quindi chi la trova lì non può saperne di più.",
        "none_osm": "Non ho trovato nessun sito di {name}, quindi i nuovi clienti hanno poche informazioni.",
        "social": "Oggi l'unico link porta alla sua pagina {platform}; chi non usa {platform} vede ben poco.",
        "other": "Oggi l'unico link porta a un'altra piattaforma, non a un sito tutto suo.",
    },
    point_praise={
        "rated": "Le sue {rating} stelle su {reviews} recensioni starebbero benissimo su una homepage.",
        "popular": "{reviews} recensioni con una media di {rating} stelle meritano un posto su una homepage tutta sua.",
    },
    point_search="Chi cerca {search} confronta diverse attività; un sito aiuta a scegliere la sua.",
    point_generic="Un sito con servizi, orari e telefono risponde alle domande prima ancora della chiamata.",
    point_ask="Posso mandarle un esempio via e-mail e richiamarla più avanti in settimana.",
    terms={
        "plumber": "idraulico",
        "electrician": "elettricista",
        "locksmith": "fabbro",
        "painter": "imbianchino",
        "landscaper": "giardiniere",
        "cleaning": "impresa di pulizie",
        "moving": "traslochi",
        "contractor": "impresa edile",
        "auto_repair": "officina meccanica",
        "barber": "barbiere",
        "nail_salon": "centro unghie",
        "hair_salon": "parrucchiere",
        "beauty_spa": "centro estetico",
        "cafe": "caffetteria",
        "bakery": "panificio",
        "bar": "bar",
        "restaurant": "ristorante",
        "dentist": "dentista",
        "physiotherapy": "fisioterapista",
        "veterinarian": "veterinario",
        "pet_grooming": "toelettatura",
        "fitness": "palestra",
        "lawyer": "avvocato",
        "accountant": "commercialista",
        "real_estate": "agenzia immobiliare",
        "photographer": "fotografo",
    },
    term_overrides={},
)

NL = Wording(
    quotes=("‘", "’"),
    decimal=",",
    thousands=".",
    subject="Een website voor {name}",
    greeting="Goedendag,",
    found={
        "serper": "Ik kwam {name} in {city} tegen op Google Maps.",
        "osm": "Ik kwam {name} tegen toen ik lokale bedrijven in {city} bekeek.",
    },
    praise={
        "rated": "U heeft {rating} sterren op basis van {reviews} beoordelingen.",
        "popular": "{reviews} beoordelingen met gemiddeld {rating} sterren: zo'n reputatie mogen nieuwe klanten best zien.",
    },
    gap={
        "none_serper": "Uw vermelding linkt alleen niet naar een website.",
        "none_osm": "Alleen kon ik geen website van u vinden.",
        "social": "De enige link die ik vond, gaat naar uw {platform}-pagina en niet naar een eigen website.",
        "other": "De enige link die ik vond, gaat naar een ander platform en niet naar een eigen website.",
    },
    why_search="Als iemand in de buurt zoekt op {search}, helpt een eigen website om voor u te kiezen en contact op te nemen.",
    why_social="Niet iedere klant gebruikt {platform}, en een eigen website is makkelijker te vinden via Google.",
    why_generic="Een eenvoudige website helpt mensen in de buurt om u te vinden, u te vertrouwen en contact op te nemen.",
    offer="Ik maak snelle, eenvoudige websites voor lokale bedrijven: uw diensten, openingstijden en telefoonnummer op één pagina die ook op mobiel goed werkt.",
    ask="Heeft u deze week tijd voor een kort telefoongesprek om te kijken of dat iets voor u is?",
    closing="Met vriendelijke groet,",
    call_open={
        "serper": "Goedendag, ik bel over de Google Maps-vermelding van {name} in {city}.",
        "osm": "Goedendag, ik bel over {name} in {city}.",
    },
    call_gap={
        "none_serper": "Het viel me op dat die niet naar een website linkt.",
        "none_osm": "Ik kon geen website van u vinden.",
        "social": "Het viel me op dat de enige link naar uw {platform}-pagina gaat.",
        "other": "Het viel me op dat de enige link naar een ander platform gaat.",
    },
    call_offer="Ik maak eenvoudige websites voor lokale bedrijven.",
    call_ask="Heeft u even tijd?",
    point_gap={
        "none_serper": "De Google Maps-vermelding heeft geen link naar een website, dus wie u daar vindt, kan nergens verder over u lezen.",
        "none_osm": "Ik kon geen website van {name} vinden, dus nieuwe klanten weten weinig over u.",
        "social": "Nu gaat de enige link naar uw {platform}-pagina; wie geen {platform} gebruikt, ziet weinig.",
        "other": "Nu gaat de enige link naar een ander platform, niet naar een eigen website.",
    },
    point_praise={
        "rated": "Uw {rating} sterren op basis van {reviews} beoordelingen zouden mooi op een homepage staan.",
        "popular": "{reviews} beoordelingen met gemiddeld {rating} sterren horen op een eigen homepage.",
    },
    point_search="Wie zoekt op {search}, vergelijkt een paar bedrijven; een website helpt om voor u te kiezen.",
    point_generic="Een website met uw diensten, openingstijden en telefoonnummer beantwoordt vragen al vóór het gesprek.",
    point_ask="Ik kan u een voorbeeld mailen en later deze week nog eens bellen.",
    terms={
        "plumber": "loodgieter",
        "electrician": "elektricien",
        "roofer": "dakdekker",
        "locksmith": "slotenmaker",
        "painter": "schilder",
        "landscaper": "hovenier",
        "cleaning": "schoonmaakbedrijf",
        "moving": "verhuisbedrijf",
        "contractor": "aannemer",
        "auto_repair": "autogarage",
        "barber": "barbier",
        "nail_salon": "nagelstudio",
        "hair_salon": "kapper",
        "beauty_spa": "schoonheidssalon",
        "bakery": "bakker",
        "restaurant": "restaurant",
        "dentist": "tandarts",
        "physiotherapy": "fysiotherapeut",
        "veterinarian": "dierenarts",
        "pet_grooming": "trimsalon",
        "fitness": "sportschool",
        "lawyer": "advocaat",
        "accountant": "boekhouder",
        "real_estate": "makelaar",
        "photographer": "fotograaf",
    },
    term_overrides={"BE": {"fitness": "fitness"}},
)

WORDINGS: Mapping[str, Wording] = {
    "en": EN,
    "fr": FR,
    "de": DE,
    "es": ES,
    "pt": PT,
    "it": IT,
    "nl": NL,
}
