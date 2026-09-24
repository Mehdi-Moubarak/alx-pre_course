<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OwnerScopeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function token(string $email): string
    {
        return $this->postJson('/api/login', ['email' => $email, 'password' => 'password'])
            ->assertOk()->json('token');
    }

    public function test_login_and_owner_sees_only_their_taxis(): void
    {
        $this->withToken($this->token('proprietaire@taxiwatch.ma'))
            ->getJson('/api/taxis')->assertOk()->assertJsonCount(3);

        $token2 = $this->token('proprietaire2@taxiwatch.ma');
        $this->app['auth']->forgetGuards();
        $this->withToken($token2)
            ->getJson('/api/taxis')->assertOk()->assertJsonCount(1);
    }

    public function test_owner_cannot_open_another_owners_trip(): void
    {
        $owner1 = User::where('email', 'proprietaire@taxiwatch.ma')->first();
        $trip = Trip::whereHas('taxi', fn ($q) => $q->where('owner_id', $owner1->id))->first();

        $this->withToken($this->token('proprietaire2@taxiwatch.ma'))
            ->getJson("/api/trips/{$trip->id}")->assertNotFound();
    }

    public function test_dashboard_endpoints_respond(): void
    {
        $this->withToken($this->token('proprietaire@taxiwatch.ma'));
        $this->getJson('/api/overview')->assertOk()->assertJsonPath('totals.taxis', 3);
        $this->getJson('/api/trips?from='.today()->subDays(13)->toDateString())->assertOk()->assertJsonStructure(['summary', 'data', 'meta']);
        $this->getJson('/api/revenue/daily?group_by=driver')->assertOk()->assertJsonCount(7, 'days');
        $this->getJson('/api/alerts?status=all')->assertOk();
        $shifts = $this->getJson('/api/shifts?from='.today()->subDays(3)->toDateString())->assertOk()->json();
        $this->putJson("/api/shifts/{$shifts[0]['id']}/declaration", ['declared_amount' => 100])
            ->assertOk()->assertJsonPath('difference', round(100 - $shifts[0]['recorded_amount'], 2));
    }

    public function test_requires_authentication(): void
    {
        $this->getJson('/api/taxis')->assertUnauthorized();
    }
}
