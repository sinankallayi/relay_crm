import {
  type Data,
  type Lead,
  type Role,
  type User,
  day,
  closed,
  sources,
  stages,
  channels,
} from './model'

const names =
  'Aditi Rohan Ishita Karan Priyanka Yash Sanjana Nikhil Sneha Varun Isha Manav Rishi Mira Anika Anand Rahul Neha Anil Pooja Kunal Megha Devika Kabir Nisha Arjun Dia Anjali Aditya Riya Asha Vishal Rhea Samir Viraj Gaurav Jay Kavya Danish Aanya Alok Aarti Raj Nitin Siddharth Simran Priya Sagar Aakash Naina Ali Deepak Harsh Kriti Diya Neel Shreya Ved Pranav Sara Dev'.split(
    ' ',
  )
const surnames =
  'Sharma Malhotra Shah Verma Reddy Rao Kapoor Patil Joshi Kumar Nair Saxena Kulkarni Bhatia Menon Fernandes Chopra Bose Singh Shetty Arora Roy Bakshi Mishra Patel Gupta Sinha Khan Desai Jain Naik Ghosh Sen Mehra Dutta Das Nambiar Pandey Khanna Iyer Agarwal Mehta Sethi Ali Bansal Dubey Bhatt Prasad Babu Kaur Chawla Nayak Anand Pal Gill Pillai Bedi'.split(
    ' ',
  )
const brands =
  'Apex Vertex Horizon Cedar Ascend Mosaic Prism Ion Zenith Solis Array Maple Pearl Nova Bloom Axis Summit Orion Delta Urban Pinnacle Flux Echo Lotus Core Haven Beacon Lime Alpha Astral Cloud Peak Blue North'.split(
    ' ',
  )
const industries = [
  'Technologies',
  'Systems',
  'Solutions',
  'Ventures',
  'Interiors',
  'Labs',
  'Digital',
  'Media',
  'Design',
  'Enterprises',
  'Consulting',
  'Studios',
  'Capital',
  'Realty',
  'Logistics',
  'Foods',
  'Works',
  'Retail',
]
const firms = [
  'Nexa Solutions',
  'Vertex Digital',
  'Craftline Studio',
  'Orbit Technologies',
  'Aster Realty',
  'Bloom Interiors',
  'Skylark Ventures',
  'Bluepeak Media',
  'Clearway Finance',
  'Ark Systems',
  'Kite Labs',
  'Summit Retail',
]
const staff = [
  'Aarav Mehta',
  'Priya Nair',
  'Vikram Singh',
  'Rohan Sharma',
  'Sneha Patel',
  'Arjun Rao',
  'Ananya Singh',
  'Karan Kapoor',
  'Meera Joshi',
  'Dev Malhotra',
  'Isha Shah',
  'Kabir Roy',
]
const photos = [
  35069306, 774909, 8427860, 220453, 415829, 5497002, 1239291, 614810, 733872, 1222271, 3769021, 1138903,
]
const recent = [
  ['Aditya Sharma', 'TechNova Solutions', 'Website', 'Qualified'],
  ['Neha Kapoor', 'Urban Nest', 'Referral', 'New'],
  ['Rahul Verma', 'PixelCraft Studio', 'Google Ads', 'Contacted'],
  ['Ishita Rao', 'Orion Foods', 'Social media', 'Converted'],
  ['Kunal Mehta', 'Crest Finance', 'Website', 'Proposal'],
  ['Riya Sen', 'Lumina Retail', 'Referral', 'Contacted'],
]
const trend = [
  23, 32, 29, 25, 36, 44, 39, 37, 46, 57, 51, 43, 47, 38, 32, 42, 57, 62, 50, 46, 51, 58, 66, 59, 49, 54,
  61, 70, 63, 74,
]
const conversions = [
  5, 7, 6, 9, 14, 11, 9, 7, 12, 17, 14, 11, 12, 9, 7, 10, 14, 19, 16, 10, 13, 17, 15, 11, 13, 17, 21, 16,
  17, 23,
]
export function seed(): Data {
  const data: Data = { firms: [], users: [], leads: [], events: [] }
  let sequence = 613
  function random() {
    sequence = (sequence * 16807) % 2147483647
    return sequence / 2147483647
  }
  data.users.push({
    id: 'root',
    role: 'Super Admin',
    name: 'Arun Kumar',
    email: 'arun@relay.example',
    manager: '',
    firm: '',
    active: true,
    photo: 2380795,
  })
  firms.forEach((name, i) => {
    const firm = 'f' + i,
      managers = i === 2 ? 0 : i === 0 ? 3 : 1 + (i % 4),
      sales = i === 0 ? 15 : 5 + ((i * 3) % 15)
    data.firms.push({
      id: firm,
      name,
      managers,
      sales,
      active: i !== 7 && i !== 10,
      created: day(-114 - i * 15),
    })
    const domain = name.toLowerCase().replaceAll(' ', '') + '.example'
    function addUser(j: number, role: Role, manager = '') {
      const name = i
        ? names[(j * 9 + i) % names.length] + ' ' + surnames[(j * 5 + i) % surnames.length]
        : staff[j]
      const u: User = {
        id: firm + 'u' + j,
        name,
        firm,
        email: name.toLowerCase().replaceAll(' ', '.') + '@' + domain,
        manager,
        role,
        active: true,
        photo: i ? undefined : photos[j],
      }
      data.users.push(u)
      return u
    }
    addUser(0, 'Firm')
    const actualManagers = i === 0 ? 2 : managers
    for (let j = 1; j <= actualManagers; j++) addUser(j, 'Manager')
    const reps: User[] = []
    for (let j = 0; j < (i === 0 ? 9 : Math.min(sales, 4 + (i % 5))); j++) {
      reps.push(
        addUser(
          1 + actualManagers + j,
          'Sales Executive',
          actualManagers ? firm + 'u' + (1 + (j % actualManagers)) : '',
        ),
      )
    }
    let index = 0
    for (let ago = 0; ago < (i ? 20 : 90); ago++) {
      const volume = i
        ? ago % 3 === 0
          ? 3
          : 1
        : ago < 30
          ? trend[29 - ago]
          : Math.round(trend[29 - (ago % 30)] * (ago < 60 ? 0.86 : 0.74))
      const wins = i
        ? Math.floor(volume * 0.35)
        : Math.round(conversions[29 - (ago % 30)] * (ago < 30 ? 1 : ago < 60 ? 0.76 : 0.61))
      for (let k = 0; k < volume; k++, index++) {
        const special = i === 0 ? recent[index] : undefined
        const first = names[(index * 17 + i) % names.length]
        const name =
          special?.[0] ||
          first + ' ' + surnames[(index * 7 + Math.floor(index / names.length) + i) % surnames.length]
        const company =
          special?.[1] ||
          brands[(index * 11 + i) % brands.length] +
            ' ' +
            industries[Math.floor(random() * industries.length)]
        const r = random()
        const source =
          special?.[2] || sources[r < 0.36 ? 0 : r < 0.6 ? 1 : r < 0.79 ? 2 : r < 0.92 ? 3 : 4]
        const stage =
          special?.[3] ||
          (k >= volume - wins ? 'Converted' : stages[random() < 0.18 ? 5 : Math.floor(random() * 4)])
        const owner = reps[index < 6 ? index % reps.length : Math.floor(random() * reps.length)].id
        const due = closed(stage)
          ? ''
          : index < 6
            ? day([0, 1, 0, 0, 2, 1][index])
            : ago < 28 && random() < (i ? 0.55 : 0.17)
              ? day(Math.max(-2, Math.floor(random() * 15) - 1))
              : ago >= 30 && ago < 60 && index % 5 === 1
                ? day(3 + (index % 25))
                : ''
        const lead: Lead = {
          id: firm + 'l' + index,
          firm,
          name,
          company,
          source,
          stage,
          owner,
          due,
          created: day(-ago),
          email:
            name.toLowerCase().replace(' ', '.') +
            '@' +
            company.split(' ')[0].toLowerCase() +
            '.example',
          phone:
            '+91 ' +
            (95000 + i * 100 + Math.floor(index / 10000)) +
            ' ' +
            String(12115 + index * 17).padStart(5, '0'),
          channel: channels[index % 4],
          time: ['10:30', '14:00', '16:30', '11:00', '15:00', '12:30'][index % 6],
          reminder: 15,
          notes: [
            'Interested in the annual plan. Share a pricing breakdown and onboarding timeline.',
            'Requested a walkthrough for the operations team.',
            'Discuss rollout dates and confirm the number of users.',
            'Prefers a call after lunch. Exploring options for two offices.',
          ][index % 4],
        }
        data.leads.push(lead)
        if (index < 60) {
          const at = Date.now() - (index + 1) * 13 * 60000
          data.events.push({
            id: 'ev' + lead.id,
            actor: owner,
            firm,
            lead: lead.id,
            action:
              stage === 'New'
                ? 'Added a lead'
                : stage === 'Converted'
                  ? 'Converted a lead'
                  : due
                    ? 'Scheduled a follow-up'
                    : 'Updated lead status',
            note: due ? lead.channel + ' with ' + name : name + ' · ' + stage,
            at,
          })
        }
      }
    }
    data.events.push({
      id: 'fa' + i,
      actor: 'root',
      firm: '',
      action: 'Created a firm',
      note: name,
      at: Date.now() - (114 + i * 15) * 86400000,
    })
  })
  return data
}
