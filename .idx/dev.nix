{ pkgs, ... }: {
  # Which NixOS channel to use
  channel = "stable-24.05";

  # Define the packages available in your environment
  packages = with pkgs; [
    nodejs_22
    openssl
    pkg-config
  ];

  # IDX-specific configuration
  idx = {
    # Search for extensions at https://open-vsx.org/
    extensions = [ 
      # "vscode-extension-id" 
    ];

    # Preview configuration
    previews = {
      enable = true;
      previews = {
        web = {
          manager = "web";
          command = [
            "npm"
            "run"
            "dev"
            "--"
            "--port"
            "$PORT"
            "--hostname"
            "0.0.0.0"
          ];
        };
      };
    };

    # Workspace lifecycle hooks
    workspace = {
      onCreate = {
        # Automatically install dependencies when the project is first created
        npm-install = "npm install";
      };
      # You can also use onStart for actions every time the VM starts
      onStart = {
        # Example: start-server = "npm run dev";
      };
    };
  };
}