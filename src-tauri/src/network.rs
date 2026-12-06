use serde::Serialize;
use std::collections::HashMap;
use std::ffi::CStr;
use std::fs;
use std::net::{Ipv4Addr, Ipv6Addr};
use std::path::Path;

#[derive(Debug, Clone, Default)]
pub struct NetDevSample {
    pub rx_bytes: u64,
    pub tx_bytes: u64,
    pub rx_packets: u64,
    pub tx_packets: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInterfaceMetrics {
    pub name: String,
    pub status: String,
    pub is_loopback: bool,
    pub mac_address: Option<String>,
    pub mtu: Option<u32>,
    pub link_speed_mbps: Option<u32>,
    pub ipv4_addresses: Vec<String>,
    pub ipv6_addresses: Vec<String>,
    pub rx_bytes_total: u64,
    pub tx_bytes_total: u64,
    pub rx_bytes_per_sec: f64,
    pub tx_bytes_per_sec: f64,
    pub rx_packets: u64,
    pub tx_packets: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkMetrics {
    pub interfaces: Vec<NetworkInterfaceMetrics>,
    pub total_rx_bytes_per_sec: f64,
    pub total_tx_bytes_per_sec: f64,
    pub total_rx_bytes: u64,
    pub total_tx_bytes: u64,
}

pub fn read_proc_net_dev() -> HashMap<String, NetDevSample> {
    let mut map = HashMap::new();
    let Ok(content) = fs::read_to_string("/proc/net/dev") else {
        return map;
    };

    for line in content.lines().skip(2) {
        let Some((iface_part, stats_part)) = line.split_once(':') else {
            continue;
        };
        let iface = iface_part.trim().to_string();
        let cols: Vec<u64> = stats_part
            .split_whitespace()
            .filter_map(|s| s.parse::<u64>().ok())
            .collect();
        if cols.len() < 10 {
            continue;
        }
        map.insert(
            iface,
            NetDevSample {
                rx_bytes: cols[0],
                rx_packets: cols[1],
                tx_bytes: cols[8],
                tx_packets: cols[9],
            },
        );
    }

    map
}

fn read_interface_ips() -> HashMap<String, (Vec<String>, Vec<String>)> {
    let mut map: HashMap<String, (Vec<String>, Vec<String>)> = HashMap::new();
    unsafe {
        let mut ifap: *mut libc::ifaddrs = std::ptr::null_mut();
        if libc::getifaddrs(&mut ifap) != 0 {
            return map;
        }

        let mut curr = ifap;
        while !curr.is_null() {
            let ifa = &*curr;
            if !ifa.ifa_name.is_null() && !ifa.ifa_addr.is_null() {
                let name = CStr::from_ptr(ifa.ifa_name).to_string_lossy().to_string();
                let family = (*ifa.ifa_addr).sa_family as i32;
                let entry = map.entry(name).or_default();

                if family == libc::AF_INET {
                    let sin = &*(ifa.ifa_addr as *const libc::sockaddr_in);
                    let ip = Ipv4Addr::from(u32::from_be(sin.sin_addr.s_addr));
                    let s = ip.to_string();
                    if !entry.0.contains(&s) {
                        entry.0.push(s);
                    }
                } else if family == libc::AF_INET6 {
                    let sin6 = &*(ifa.ifa_addr as *const libc::sockaddr_in6);
                    let ip = Ipv6Addr::from(sin6.sin6_addr.s6_addr);
                    let s = ip.to_string();
                    if !entry.1.contains(&s) {
                        entry.1.push(s);
                    }
                }
            }
            curr = (*curr).ifa_next;
        }

        libc::freeifaddrs(ifap);
    }
    map
}

pub fn collect_network_metrics(
    prev_samples: Option<&HashMap<String, NetDevSample>>,
    elapsed_secs: f64,
) -> (NetworkMetrics, HashMap<String, NetDevSample>) {
    let curr_samples = read_proc_net_dev();
    let ip_map = read_interface_ips();

    let mut interfaces = Vec::new();
    let mut total_rx_bps = 0.0f64;
    let mut total_tx_bps = 0.0f64;
    let mut total_rx_bytes = 0u64;
    let mut total_tx_bytes = 0u64;

    let mut names: Vec<String> = curr_samples.keys().cloned().collect();
    names.sort();

    for name in names {
        let Some(curr) = curr_samples.get(&name) else {
            continue;
        };
        let sys_path = Path::new("/sys/class/net").join(&name);

        let operstate = fs::read_to_string(sys_path.join("operstate"))
            .unwrap_or_else(|_| "unknown".to_string())
            .trim()
            .to_string();

        let is_loopback = name == "lo" || operstate == "loopback" || {
            fs::read_to_string(sys_path.join("type"))
                .ok()
                .and_then(|s| s.trim().parse::<u32>().ok())
                == Some(772)
        };

        let mac_address = fs::read_to_string(sys_path.join("address"))
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && s != "00:00:00:00:00:00");

        let mtu = fs::read_to_string(sys_path.join("mtu"))
            .ok()
            .and_then(|s| s.trim().parse::<u32>().ok());

        let link_speed_mbps = fs::read_to_string(sys_path.join("speed"))
            .ok()
            .and_then(|s| s.trim().parse::<i32>().ok())
            .filter(|&v| v > 0)
            .map(|v| v as u32);

        let (rx_bps, tx_bps) = if elapsed_secs > 0.05 {
            if let Some(prev) = prev_samples.and_then(|m| m.get(&name)) {
                let drx = curr.rx_bytes.saturating_sub(prev.rx_bytes) as f64;
                let dtx = curr.tx_bytes.saturating_sub(prev.tx_bytes) as f64;
                (drx / elapsed_secs, dtx / elapsed_secs)
            } else {
                (0.0, 0.0)
            }
        } else {
            (0.0, 0.0)
        };

        if !is_loopback {
            total_rx_bps += rx_bps;
            total_tx_bps += tx_bps;
            total_rx_bytes = total_rx_bytes.saturating_add(curr.rx_bytes);
            total_tx_bytes = total_tx_bytes.saturating_add(curr.tx_bytes);
        }

        let (ipv4_addresses, ipv6_addresses) = ip_map.get(&name).cloned().unwrap_or_default();

        interfaces.push(NetworkInterfaceMetrics {
            name,
            status: operstate,
            is_loopback,
            mac_address,
            mtu,
            link_speed_mbps,
            ipv4_addresses,
            ipv6_addresses,
            rx_bytes_total: curr.rx_bytes,
            tx_bytes_total: curr.tx_bytes,
            rx_bytes_per_sec: rx_bps,
            tx_bytes_per_sec: tx_bps,
            rx_packets: curr.rx_packets,
            tx_packets: curr.tx_packets,
        });
    }

    // Put active non-loopback interfaces first
    interfaces.sort_by(|a, b| {
        a.is_loopback
            .cmp(&b.is_loopback)
            .then_with(|| (b.status == "up").cmp(&(a.status == "up")))
            .then_with(|| a.name.cmp(&b.name))
    });

    let metrics = NetworkMetrics {
        interfaces,
        total_rx_bytes_per_sec: total_rx_bps,
        total_tx_bytes_per_sec: total_tx_bps,
        total_rx_bytes,
        total_tx_bytes,
    };

    (metrics, curr_samples)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_collect_network_metrics_has_loopback() {
        let (net, _dev) = collect_network_metrics(None, 0.0);
        assert!(net.interfaces.iter().any(|i| i.name == "lo"));
    }
}

