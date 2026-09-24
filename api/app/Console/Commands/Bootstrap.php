<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

/** Utilisé au démarrage du conteneur : migrations + données de démo si la base est vide. */
class Bootstrap extends Command
{
    protected $signature = 'taxiwatch:bootstrap {--fresh : Réinitialise la base et régénère 2 semaines d\'historique}';

    protected $description = 'Prépare la base de données TaxiWatch (migrations + données de démonstration)';

    public function handle(): int
    {
        if ($this->option('fresh')) {
            $this->call('migrate:fresh', ['--force' => true, '--seed' => true]);

            return self::SUCCESS;
        }

        $this->call('migrate', ['--force' => true]);
        if (Schema::hasTable('users') && User::count() === 0) {
            $this->info('Base vide : génération de 2 semaines d\'historique…');
            $this->call('db:seed', ['--force' => true]);
        }

        return self::SUCCESS;
    }
}
