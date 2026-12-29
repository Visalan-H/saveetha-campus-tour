// The college bus routes. Names follow the pickup list for 22 December 2026, and
// numbers the timing list of 23 July 2026 on https://saveetha.ac.in/bus-routes/.
// The last three run on the timing list only. A route without a readable number on
// that list carries its name only. The list gives 14B and 8C to two routes each.
export const BUS_ROUTES = [
  ['Ennore', '1'], ['Royapuram', '1A'], ['Royapuram-II', '1G'], ['Tondairpet', '1B'], ['Toll gate', '1C'], ['IOC', '1D'],
  ['Maha Rani', '1F'], ['Mint', '1E'], ['Minjur', '2'], ['Mathur', '2C'], ['Arul Nagar', '2B'], ['Madhavaram Milk Colony', '2A'],
  ['MKB Nagar', '3B'], ['Moolakadai', '3A'], ['Villivakkam', '3E'], ['TVK Nagar', '3C'], ['MR Nagar', '3D'], ['Perambur', '3'],
  ['Madhavaram', '2D'], ['Purasaiwakkam', '4'], ['Chintamani', '4B'], ['Choolai', '4A'], ['Retteri', '5'], ['Retteri II'],
  ['Welding Shop', '5B'], ['Kolathur', '5A'], ['Ayapakkam', '6'], ['Ayapakkam-II', '6C'], ['Thiruverkadu', '6B'], ['Korattur', '6A'],
  ['Ponneri', '25'], ['Redhills', '7'], ['Redhills-II', '7E'], ['Puzhal Camp', '7B'], ['Surapet'], ['Oragadam', '7D'],
  ['Ambattur OT', '7A'], ['Ambattur OT-2', '7F'], ['Avadi veltech', '8'], ['Avadi Murugappa', '8B'], ['Avadi Checkpost', '8C'], ['Mittanamalli', '8C'],
  ['Pattabiram', '8A'], ['Thirumullaivoyal', '7C'], ['Arcot', '24'], ['Walaja', '24A'], ['Kaveripakkam', '24B'], ['Cheyyar'],
  ['Kanchipuram-1', '9'], ['Kanchipuram-2', '9A'], ['Kanchipuram-3', '9B'], ['Kanchipuram-4', '9C'], ['Kanchipuram-5', '9D'], ['Kanchipuram-6', '9E'],
  ['Kanchipuram-7', '9F'], ['Kanchipuram-8', '9G'], ['Vallakottai', '27'], ['Thiruttani', '10D'], ['Sholinghur', '10E'], ['Arakonnam-1', '10'],
  ['Arakonnam-2', '10A'], ['Arakonnam-3', '10B'], ['Arakonnam-4', '10C'], ['Salai', '10F'], ['Thakkolam', '11'], ['Nemili', '11A'],
  ['VGP', '12'], ['Foreshore Estate', '13B'], ['Light House', '13'], ['Chintadripet', '13A'], ['Thirunindravur', '14'], ['Thirunindravur-2', '14E'],
  ['Thiruvallur', '14B'], ['GRT MV - Nagar', '14A'], ['GRT MV - Nagar-2', '14B'], ['Aranvoyal', '14F'], ['Kadambathur', '14C'], ['Anna Nagar - 1', '15'],
  ['Anna Nagar - 2', '15A'], ['Anna Nagar - 3', '15B'], ['Anna Nagar - 4', '15C'], ['Choolaimedu', '13C'], ['ValluvarKottam', '16A'], ['KK nagar', '16C'],
  ['T Nagar', '16B'], ['T Nagar-II', '16D'], ['Vadapalani', '16E'], ['Nesapakkam', '16'], ['Ashok Nagar'], ['Aminjikarai', '17'],
  ['Velachery', '18'], ['Velachery-2', '18B'], ['Adambakkam', '18D'], ['Medavakkam', '19'], ['Kilkattalai', '19B'], ['Porur'],
  ['Nanganallur'], ['Selaiyur', '19A'], ['Chengalpet', '26'], ['Guduvanchery', '20'], ['Kattankulathur', '20B'], ['Kelambakkam', '23'],
  ['Vandalur', '21'], ['Hasthinapuram', '21A'], ['Pozhichalur JN'], ['MIT', '22C'], ['Tambaram', '20A'], ['Perungudi', '19E'],
  ['Pallikaranai', '19C'], ['Madambakkam', '19D'], ['Mappedu'], ['Vandalur Gate', '20C'], ['Pallavaram', '21B'], ['Pammal', '22A'],
  ['Guindy', '18A'], ['Kundrathur', '21D'], ['SRMC', '22'], ['CMBT', '17A'], ['Maduravoyal', '17B'], ['Vanagaram', '17C'], ['Poonamallee'],
  ['Periyar Nagar', '5C'], ['Kadambathur-2', '14D'], ['Chrompet', '21C'],
].map(([name, number = '']) => ({ name, number }));

// The lot holds fewer buses than there are routes. Plain numbers park first, then
// A, B and so on, so every part of the city keeps a bus. The rows keep the list order.
export function parkedRoutes(bays) {
  const rank = ({ number }) => (number ? number.replace(/\d+/, '') : '~');
  const chosen = new Set([...BUS_ROUTES].sort((a, b) => (rank(a) < rank(b) ? -1 : Number(rank(a) > rank(b)))).slice(0, bays));
  return BUS_ROUTES.filter((route) => chosen.has(route));
}
