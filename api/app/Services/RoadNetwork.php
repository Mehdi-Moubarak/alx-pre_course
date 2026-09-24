<?php

namespace App\Services;

/**
 * Graphe routier simplifié de Casablanca (shared/casablanca-roads.json),
 * partagé avec le simulateur. Sert au seeder pour générer des trajets.
 */
class RoadNetwork
{
    public array $nodes = [];

    private array $adj = [];

    public static function load(): self
    {
        $file = config('taxiwatch.shared_dir').'/casablanca-roads.json';
        $json = json_decode(file_get_contents($file), true);
        $net = new self;
        $net->nodes = $json['nodes'];
        foreach ($json['edges'] as [$a, $b]) {
            $d = Geo::distanceKm($net->nodes[$a]['lat'], $net->nodes[$a]['lng'], $net->nodes[$b]['lat'], $net->nodes[$b]['lng']);
            $net->adj[$a][$b] = $d;
            $net->adj[$b][$a] = $d;
        }

        return $net;
    }

    public function randomNode(?string $except = null): string
    {
        $ids = array_values(array_diff(array_keys($this->nodes), [$except]));

        return $ids[mt_rand(0, count($ids) - 1)];
    }

    /** Plus court chemin (Dijkstra) : liste d'identifiants de nœuds. */
    public function shortestPath(string $from, string $to): array
    {
        $dist = array_fill_keys(array_keys($this->nodes), INF);
        $prev = [];
        $dist[$from] = 0;
        $queue = $dist;

        while ($queue) {
            asort($queue);
            $u = array_key_first($queue);
            unset($queue[$u]);
            if ($u === $to || $dist[$u] === INF) {
                break;
            }
            foreach ($this->adj[$u] ?? [] as $v => $w) {
                if (isset($queue[$v]) && $dist[$u] + $w < $dist[$v]) {
                    $dist[$v] = $queue[$v] = $dist[$u] + $w;
                    $prev[$v] = $u;
                }
            }
        }

        $path = [$to];
        while (end($path) !== $from) {
            $path[] = $prev[end($path)];
        }

        return array_reverse($path);
    }

    /** Polyligne densifiée (un point tous les ~$stepKm) le long du chemin. */
    public function polyline(array $nodeIds, float $stepKm = 0.15): array
    {
        $points = [];
        for ($i = 1; $i < count($nodeIds); $i++) {
            $a = $this->nodes[$nodeIds[$i - 1]];
            $b = $this->nodes[$nodeIds[$i]];
            $n = max(1, (int) ceil(Geo::distanceKm($a['lat'], $a['lng'], $b['lat'], $b['lng']) / $stepKm));
            for ($k = 0; $k < $n; $k++) {
                $f = $k / $n;
                $points[] = [round($a['lat'] + ($b['lat'] - $a['lat']) * $f, 6), round($a['lng'] + ($b['lng'] - $a['lng']) * $f, 6)];
            }
        }
        $last = $this->nodes[end($nodeIds)];
        $points[] = [$last['lat'], $last['lng']];

        return $points;
    }
}
