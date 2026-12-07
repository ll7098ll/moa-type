mod app;
mod components;
mod pages;
mod state;

use app::App;
use leptos::prelude::*;

fn main() {
    mount_to_body(App);
}
