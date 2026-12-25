// The college bus routes in the order of the pickup list for 22 December 2026.
// Numbers come from the transport office route sheet. A route the sheet does not
// number carries its name only. The sheet gives 10 and 14B to two routes each.
export const BUS_ROUTES = [
  ['Ennore', '1'], ['Royapuram', '1A'], ['Royapuram-II'], ['Tondairpet', '1B'], ['Toll gate', '1C'], ['IOC', '1D'],
  ['Maha Rani'], ['Mint', '1E'], ['Minjur'], ['Mathur'], ['Arul Nagar', '2B'], ['Madhavaram Milk Colony', '2A'],
  ['MKB Nagar', '3B'], ['Moolakadai', '3A'], ['Villivakkam'], ['TVK Nagar', '3C'], ['MR Nagar', '3D'], ['Perambur', '3'],
  ['Madhavaram'], ['Purasaiwakkam', '4'], ['Chintamani'], ['Choolai', '4A'], ['Retteri', '5'], ['Retteri II'],
  ['Welding Shop'], ['Kolathur', '5A'], ['Ayapakkam', '6'], ['Ayapakkam-II'], ['Thiruverkadu'], ['Korattur', '6A'],
  ['Ponneri'], ['Redhills', '7'], ['Redhills-II', '7F'], ['Puzhal Camp', '7B'], ['Surapet'], ['Oragadam', '7D'],
  ['Ambattur OT', '7A'], ['Ambattur OT-2'], ['Avadi veltech', '8'], ['Avadi Murugappa'], ['Avadi Checkpost'], ['Mittanamalli'],
  ['Pattabiram', '8A'], ['Thirumullaivoyal', '7C'], ['Arcot', '24'], ['Walaja'], ['Kaveripakkam'], ['Cheyyar'],
  ['Kanchipuram-1', '10'], ['Kanchipuram-2', '9A'], ['Kanchipuram-3', '9B'], ['Kanchipuram-4', '9C'], ['Kanchipuram-5', '9D'], ['Kanchipuram-6'],
  ['Kanchipuram-7'], ['Kanchipuram-8'], ['Vallakottai'], ['Thiruttani', '10D'], ['Sholinghur', '10E'], ['Arakonnam-1', '10'],
  ['Arakonnam-2', '10A'], ['Arakonnam-3', '10B'], ['Arakonnam-4'], ['Salai'], ['Thakkolam', '11'], ['Nemili'],
  ['VGP', '12'], ['Foreshore Estate', '13B'], ['Light House', '13'], ['Chintadripet', '13A'], ['Thirunindravur', '14'], ['Thirunindravur-2', '14E'],
  ['Thiruvallur', '14B'], ['GRT MV - Nagar', '14A'], ['GRT MV - Nagar-2', '14B'], ['Aranvoyal'], ['Kadambathur', '14C'], ['Anna Nagar - 1', '15'],
  ['Anna Nagar - 2', '15A'], ['Anna Nagar - 3', '15B'], ['Anna Nagar - 4'], ['Choolaimedu', '13C'], ['ValluvarKottam', '16A'], ['KK nagar', '16C'],
  ['T Nagar', '16B'], ['T Nagar-II', '16D'], ['Vadapalani'], ['Nesapakkam', '16'], ['Ashok Nagar'], ['Aminijikarai', '17'],
  ['Velachery', '18'], ['Velachery-2', '18B'], ['Adambakkam'], ['Medavakkam', '19'], ['Kilkattalai', '19B'], ['Porur', '18C'],
  ['Nanganallur'], ['Selaiyur', '19A'], ['Chengalpet', '20B'], ['Guduvanchery', '20'], ['Kattankulathur'], ['Kelambakkam', '23'],
  ['Vandalur', '21'], ['Hasthinapuram', '21A'], ['Pozhichalur JN'], ['MIT'], ['Tambaram', '20A'], ['Perungudi'],
  ['Pallikaranai', '19C'], ['Madambakkam'], ['Mappedu'], ['Vandalur Gate'], ['Pallavaram', '21B'], ['Pammal'],
  ['Guindy', '18A'], ['Kundrathur', '21D'], ['SRMC', '22'], ['CMBT', '17A'], ['Maduravoyal'], ['Vanagaram'], ['Poonamallee'],
].map(([name, number = ''], i) => ({ serial: i + 1, name, number }));

// The lot holds fewer buses than there are routes. Every numbered route parks,
// then unnumbered ones fill the remaining bays. The rows keep the list order.
export function parkedRoutes(bays) {
  const numbered = BUS_ROUTES.filter((r) => r.number), plain = BUS_ROUTES.filter((r) => !r.number);
  return [...numbered, ...plain].slice(0, bays).sort((a, b) => a.serial - b.serial);
}
