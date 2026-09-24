<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('taxiwatch:detect-gaps')->everyMinute();
