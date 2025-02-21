"""Trade categories (categories.py) as OpenStreetMap tag filters, for the free place source.

Each category lists filters; a place matching any of them belongs to it. Within one filter,
`&` joins tags that must all match. Tags follow the OSM wiki's Map features
(https://wiki.openstreetmap.org/wiki/Map_features) and its craft, shop, amenity, office,
healthcare and leisure keys. A test checks that every category has an entry.
"""

OSM_TAGS: dict[str, tuple[str, ...]] = {
    "plumber": ("craft=plumber",),
    "electrician": ("craft=electrician",),
    "hvac": ("craft=hvac",),
    "roofer": ("craft=roofer",),
    "locksmith": ("craft=locksmith", "shop=locksmith"),
    "painter": ("craft=painter",),
    "landscaper": ("craft=gardener", "craft=landscaper"),
    "cleaning": ("craft=cleaning", "office=cleaning"),
    "moving": ("office=moving_company",),
    "contractor": ("craft=builder", "craft=carpenter", "office=construction_company"),
    "auto_repair": ("shop=car_repair",),
    "barber": ("shop=hairdresser&hairdresser=barber", "shop=barber"),
    "nail_salon": ("shop=beauty&beauty=nails",),
    "hair_salon": ("shop=hairdresser",),
    "beauty_spa": ("shop=beauty", "shop=massage", "leisure=spa"),
    "cafe": ("amenity=cafe",),
    "bakery": ("shop=bakery", "shop=pastry"),
    "bar": ("amenity=bar", "amenity=pub"),
    "restaurant": ("amenity=restaurant", "amenity=fast_food"),
    "dentist": ("amenity=dentist", "healthcare=dentist"),
    "physiotherapy": ("healthcare=physiotherapist", "healthcare=chiropractor"),
    "veterinarian": ("amenity=veterinary",),
    "pet_grooming": ("shop=pet_grooming",),
    "clinic": ("amenity=clinic", "amenity=doctors"),
    "fitness": ("leisure=fitness_centre",),
    "lawyer": ("office=lawyer", "office=notary"),
    "accountant": ("office=accountant", "office=tax_advisor"),
    "real_estate": ("office=estate_agent",),
    "photographer": ("craft=photographer", "shop=photo"),
    "retail": ("shop=florist", "shop=gift", "shop=clothes", "shop=boutique"),
}

# Keys that make an element a business, for the name match of trades the table does not know.
BUSINESS_KEYS = ("craft", "shop", "amenity", "office", "healthcare", "leisure")
